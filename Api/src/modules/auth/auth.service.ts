import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import {
  DataSource,
  IsNull,
  Not,
  QueryFailedError,
  type EntityManager,
} from 'typeorm';
import type { Environment } from '../../config/environment.js';
import { AuthSessionSchema } from '../../database/schemas/auth-session.schema.js';
import { EmailVerificationTokenSchema } from '../../database/schemas/email-verification-token.schema.js';
import { PasswordResetTokenSchema } from '../../database/schemas/password-reset-token.schema.js';
import { PostalItemSchema } from '../../database/schemas/postal-item.schema.js';
import { UserSchema, type User } from '../../database/schemas/user.schema.js';
import { AppError } from '../../lib/app-error.js';
import {
  hashPassword,
  passwordNeedsRehash,
  verifyPassword,
} from '../../lib/password.js';
import { createOpaqueToken, hashToken } from '../../lib/token.js';
import type { MailService } from '../mail/mail.service.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import type { AuthenticatedUser, AuthenticationResult } from './auth.types.js';

const dummyPasswordHash = hashPassword('not a real user password');

export class AuthService {
  private readonly refreshTokenTtlMilliseconds: number;
  private readonly emailVerificationTtlMilliseconds: number;
  private readonly passwordResetTtlMilliseconds: number;

  constructor(
    private readonly dataSource: DataSource,
    private readonly mailService: MailService,
    private readonly environment: Environment,
  ) {
    this.refreshTokenTtlMilliseconds =
      environment.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000;
    this.emailVerificationTtlMilliseconds =
      environment.EMAIL_VERIFICATION_TTL_HOURS * 60 * 60 * 1000;
    this.passwordResetTtlMilliseconds =
      environment.PASSWORD_RESET_TTL_MINUTES * 60 * 1000;
  }

  async register(input: RegisterInput) {
    const passwordHash = await hashPassword(input.password);

    try {
      const { user, verificationToken } = await this.dataSource.transaction(
        async (manager) => {
          const user = await manager.getRepository(UserSchema).save({
            email: input.email,
            passwordHash,
            emailVerifiedAt: null,
            role: 'client',
            fullName: input.fullName ?? null,
            address: input.address ?? null,
            phone: input.phone ?? null,
          });
          const verificationToken = await this.replaceVerificationToken(
            user.id,
            manager,
          );

          return { user, verificationToken };
        },
      );

      await this.sendVerificationEmail(user.email, verificationToken);

      return {
        user: this.toAuthenticatedUser(user),
        message:
          'Registration successful. Check your email to verify your account' as const,
      };
    } catch (error: unknown) {
      if (this.isUniqueEmailViolation(error)) {
        throw new AppError(
          409,
          'An account with this email already exists',
          'EMAIL_ALREADY_REGISTERED',
        );
      }
      throw error;
    }
  }

  async confirmEmail(token: string) {
    const tokenHash = hashToken(token);

    await this.dataSource.transaction(async (manager) => {
      const verification = await manager
        .getRepository(EmailVerificationTokenSchema)
        .createQueryBuilder('verification')
        .setLock('pessimistic_write')
        .where('verification.tokenHash = :tokenHash', { tokenHash })
        .getOne();

      if (!verification) {
        throw this.invalidVerificationToken();
      }
      if (verification.consumedAt) {
        return;
      }
      if (verification.expiresAt.getTime() <= Date.now()) {
        throw this.invalidVerificationToken();
      }

      const user = await manager
        .getRepository(UserSchema)
        .findOneBy({ id: verification.userId });
      if (!user) {
        throw this.invalidVerificationToken();
      }

      const confirmedAt = new Date();
      await manager
        .getRepository(UserSchema)
        .update({ id: verification.userId }, { emailVerifiedAt: confirmedAt });
      await manager
        .getRepository(EmailVerificationTokenSchema)
        .update({ id: verification.id }, { consumedAt: confirmedAt });
      await manager
        .createQueryBuilder()
        .update(PostalItemSchema)
        .set({ recipientUserId: user.id })
        .where('"recipient_user_id" IS NULL')
        .andWhere('LOWER("recipient_email") = LOWER(:email)', {
          email: user.email,
        })
        .execute();
    });

    return { message: 'Email confirmed' as const };
  }

  async resendVerificationEmail(email: string) {
    const response = {
      message:
        'If an unverified account exists for that email, a verification link has been sent' as const,
    };
    const user = await this.findUserByEmail(email);

    if (!user || user.emailVerifiedAt) {
      return response;
    }

    const token = await this.dataSource.transaction(async (manager) => {
      const lockedUser = await manager
        .getRepository(UserSchema)
        .createQueryBuilder('user')
        .setLock('pessimistic_write')
        .where('user.id = :userId', { userId: user.id })
        .getOne();

      if (!lockedUser || lockedUser.emailVerifiedAt) {
        return null;
      }

      return this.replaceVerificationToken(user.id, manager);
    });

    if (token) {
      try {
        await this.sendVerificationEmail(user.email, token);
      } catch (error: unknown) {
        console.error('Failed to resend verification email', error);
      }
    }

    return response;
  }

  async login(input: LoginInput): Promise<AuthenticationResult> {
    const user = await this.findUserByEmailForAuthentication(input.email);
    const passwordMatches = await verifyPassword(
      input.password,
      user?.passwordHash ?? (await dummyPasswordHash),
    );

    if (!user || !passwordMatches) {
      throw new AppError(
        401,
        'Invalid email or password',
        'INVALID_CREDENTIALS',
      );
    }
    if (!user.emailVerifiedAt) {
      throw new AppError(
        403,
        'Email address is not verified',
        'EMAIL_NOT_VERIFIED',
      );
    }

    if (passwordNeedsRehash(user.passwordHash)) {
      await this.dataSource
        .getRepository(UserSchema)
        .update(
          { id: user.id },
          { passwordHash: await hashPassword(input.password) },
        );
    }

    return this.issueTokens(user);
  }

  async refresh(refreshToken: string): Promise<AuthenticationResult> {
    const refreshTokenHash = hashToken(refreshToken);

    return this.dataSource.transaction(async (manager) => {
      const sessionRepository = manager.getRepository(AuthSessionSchema);
      const session = await sessionRepository
        .createQueryBuilder('session')
        .setLock('pessimistic_write')
        .where('session.refreshTokenHash = :refreshTokenHash', {
          refreshTokenHash,
        })
        .getOne();

      if (
        !session ||
        session.revokedAt ||
        session.expiresAt.getTime() <= Date.now()
      ) {
        throw this.invalidRefreshToken();
      }

      const user = await manager
        .getRepository(UserSchema)
        .findOneBy({ id: session.userId });
      if (!user) {
        throw this.invalidRefreshToken();
      }
      if (!user.emailVerifiedAt) {
        throw new AppError(
          403,
          'Email address is not verified',
          'EMAIL_NOT_VERIFIED',
        );
      }

      const rotatedRefreshToken = createOpaqueToken();
      await sessionRepository.update(
        { id: session.id },
        {
          refreshTokenHash: hashToken(rotatedRefreshToken),
          expiresAt: new Date(Date.now() + this.refreshTokenTtlMilliseconds),
        },
      );

      return this.createAuthenticationResult(
        user,
        session.id,
        rotatedRefreshToken,
      );
    });
  }

  async logout(sessionId: string, userId: string) {
    await this.dataSource
      .getRepository(AuthSessionSchema)
      .update({ id: sessionId, userId }, { revokedAt: new Date() });

    return { message: 'Logged out' as const };
  }

  async changePassword(
    userId: string,
    currentSessionId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const newPasswordHash = await hashPassword(newPassword);

    await this.dataSource.transaction(async (manager) => {
      const user = await manager
        .getRepository(UserSchema)
        .createQueryBuilder('user')
        .addSelect('user.passwordHash')
        .setLock('pessimistic_write')
        .where('user.id = :userId', { userId })
        .getOne();

      if (
        !user ||
        !(await verifyPassword(currentPassword, user.passwordHash))
      ) {
        throw new AppError(
          401,
          'Current password is incorrect',
          'INVALID_CURRENT_PASSWORD',
        );
      }

      await manager
        .getRepository(UserSchema)
        .update({ id: userId }, { passwordHash: newPasswordHash });
      await manager.getRepository(AuthSessionSchema).update(
        {
          userId,
          id: Not(currentSessionId),
          revokedAt: IsNull(),
        },
        { revokedAt: new Date() },
      );
    });

    return { message: 'Password changed successfully' as const };
  }

  async forgotPassword(email: string) {
    const response = {
      message:
        'If an account exists for that email, a password reset link has been sent' as const,
    };
    const user = await this.findUserByEmail(email);

    if (!user) {
      return response;
    }

    const token = await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(PasswordResetTokenSchema);
      await repository.delete({ userId: user.id });
      const token = createOpaqueToken();

      await repository.save({
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + this.passwordResetTtlMilliseconds),
        consumedAt: null,
      });

      return token;
    });

    try {
      await this.sendPasswordResetEmail(user.email, token);
    } catch (error: unknown) {
      console.error('Failed to send password reset email', error);
    }

    return response;
  }

  async resetPassword(token: string, newPassword: string) {
    const tokenHash = hashToken(token);
    const passwordHash = await hashPassword(newPassword);

    await this.dataSource.transaction(async (manager) => {
      const resetToken = await manager
        .getRepository(PasswordResetTokenSchema)
        .createQueryBuilder('resetToken')
        .setLock('pessimistic_write')
        .where('resetToken.tokenHash = :tokenHash', { tokenHash })
        .getOne();

      if (
        !resetToken ||
        resetToken.consumedAt ||
        resetToken.expiresAt.getTime() <= Date.now()
      ) {
        throw new AppError(
          400,
          'Invalid or expired password reset token',
          'INVALID_PASSWORD_RESET_TOKEN',
        );
      }

      const resetAt = new Date();
      await manager
        .getRepository(UserSchema)
        .update({ id: resetToken.userId }, { passwordHash });
      await manager
        .getRepository(PasswordResetTokenSchema)
        .update({ id: resetToken.id }, { consumedAt: resetAt });
      await manager
        .getRepository(AuthSessionSchema)
        .update({ userId: resetToken.userId }, { revokedAt: resetAt });
    });

    return { message: 'Password reset successfully' as const };
  }

  private async issueTokens(user: User): Promise<AuthenticationResult> {
    const refreshToken = createOpaqueToken();
    const session = await this.dataSource
      .getRepository(AuthSessionSchema)
      .save({
        userId: user.id,
        refreshTokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + this.refreshTokenTtlMilliseconds),
        revokedAt: null,
      });

    return this.createAuthenticationResult(user, session.id, refreshToken);
  }

  private createAuthenticationResult(
    user: User,
    sessionId: string,
    refreshToken: string,
  ): AuthenticationResult {
    const accessToken = jwt.sign(
      { sid: sessionId },
      this.environment.JWT_SECRET,
      {
        subject: user.id,
        jwtid: randomUUID(),
        issuer: this.environment.JWT_ISSUER,
        audience: this.environment.JWT_AUDIENCE,
        expiresIn: this.environment.JWT_ACCESS_TTL_SECONDS,
        algorithm: 'HS256',
      },
    );

    return {
      user: this.toAuthenticatedUser(user),
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.environment.JWT_ACCESS_TTL_SECONDS,
    };
  }

  private async replaceVerificationToken(
    userId: string,
    manager: EntityManager,
  ): Promise<string> {
    const repository = manager.getRepository(EmailVerificationTokenSchema);
    const token = createOpaqueToken();

    await repository.delete({ userId });
    await repository.save({
      userId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + this.emailVerificationTtlMilliseconds),
      consumedAt: null,
    });

    return token;
  }

  private async findUserByEmail(email: string): Promise<User | null> {
    return this.dataSource.getRepository(UserSchema).findOneBy({ email });
  }

  private async findUserByEmailForAuthentication(
    email: string,
  ): Promise<User | null> {
    return this.dataSource
      .getRepository(UserSchema)
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();
  }

  private toAuthenticatedUser(user: User): AuthenticatedUser {
    return {
      id: user.id,
      email: user.email,
      emailVerified: user.emailVerifiedAt !== null,
      role: user.role,
      fullName: user.fullName,
      address: user.address,
      phone: user.phone,
      officeId: user.officeId,
    };
  }

  private async sendVerificationEmail(
    email: string,
    token: string,
  ): Promise<void> {
    const verificationUrl = new URL(this.environment.EMAIL_VERIFICATION_URL);
    verificationUrl.searchParams.set('token', token);
    const url = verificationUrl.toString();
    const htmlUrl = url.replaceAll('&', '&amp;');

    await this.mailService.send({
      to: email,
      subject: 'Verify your Postal Service email address',
      text: `Verify your Postal Service email address by opening this link: ${url}`,
      html: `<p>Welcome to Postal Service.</p><p><a href="${htmlUrl}">Verify your email address</a></p>`,
    });
  }

  private async sendPasswordResetEmail(
    email: string,
    token: string,
  ): Promise<void> {
    const resetUrl = new URL(this.environment.PASSWORD_RESET_URL);
    resetUrl.searchParams.set('token', token);
    const url = resetUrl.toString();
    const htmlUrl = url.replaceAll('&', '&amp;');

    await this.mailService.send({
      to: email,
      subject: 'Reset your Postal Service password',
      text: `Reset your Postal Service password by opening this link: ${url}`,
      html: `<p>We received a request to reset your Postal Service password.</p><p><a href="${htmlUrl}">Reset your password</a></p><p>If you did not request this, you can ignore this email.</p>`,
    });
  }

  private invalidVerificationToken(): AppError {
    return new AppError(
      400,
      'Invalid or expired email verification token',
      'INVALID_EMAIL_VERIFICATION_TOKEN',
    );
  }

  private invalidRefreshToken(): AppError {
    return new AppError(
      401,
      'Invalid or expired refresh token',
      'INVALID_REFRESH_TOKEN',
    );
  }

  private isUniqueEmailViolation(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) {
      return false;
    }

    const driverError = error.driverError as {
      code?: string;
      constraint?: string;
    };
    return (
      driverError.code === '23505' &&
      driverError.constraint === 'uq_users_email'
    );
  }
}
