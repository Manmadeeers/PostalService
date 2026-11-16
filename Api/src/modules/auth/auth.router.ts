import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { DataSource } from 'typeorm';
import type { Environment } from '../../config/environment.js';
import { AppError } from '../../lib/app-error.js';
import { asyncHandler } from '../../lib/async-handler.js';
import { parseBody } from '../../lib/validation.js';
import { createAuthenticationMiddleware } from '../../middleware/authenticate.js';
import type { MailService } from '../mail/mail.service.js';
import {
  changePasswordSchema,
  confirmEmailSchema,
  forgotPasswordSchema,
  loginSchema,
  refreshTokenSchema,
  registerSchema,
  resendVerificationEmailSchema,
  resetPasswordSchema,
} from './auth.schemas.js';
import { AuthService } from './auth.service.js';

function limiter(limit: number) {
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
  });
}

export function createAuthRouter(
  dataSource: DataSource,
  mailService: MailService,
  environment: Environment,
): Router {
  const router = Router();
  const authService = new AuthService(dataSource, mailService, environment);
  const authenticate = createAuthenticationMiddleware(dataSource, environment);

  router.post(
    '/register',
    limiter(5),
    asyncHandler(async (request, response) => {
      const input = parseBody(registerSchema, request.body);
      response.status(201).json(await authService.register(input));
    }),
  );

  router.post(
    '/login',
    limiter(10),
    asyncHandler(async (request, response) => {
      const input = parseBody(loginSchema, request.body);
      response.json(await authService.login(input));
    }),
  );

  router.post(
    '/refresh-token',
    limiter(20),
    asyncHandler(async (request, response) => {
      const { refreshToken } = parseBody(refreshTokenSchema, request.body);
      response.json(await authService.refresh(refreshToken));
    }),
  );

  router.post(
    '/logout',
    authenticate,
    asyncHandler(async (request, response) => {
      const user = requireRequestUser(request.user);
      response.json(await authService.logout(user.sessionId, user.id));
    }),
  );

  router.post(
    '/change-password',
    limiter(5),
    authenticate,
    asyncHandler(async (request, response) => {
      const user = requireRequestUser(request.user);
      const input = parseBody(changePasswordSchema, request.body);
      response.json(
        await authService.changePassword(
          user.id,
          user.sessionId,
          input.currentPassword,
          input.newPassword,
        ),
      );
    }),
  );

  router.post(
    '/confirm-email',
    limiter(10),
    asyncHandler(async (request, response) => {
      const { token } = parseBody(confirmEmailSchema, request.body);
      response.json(await authService.confirmEmail(token));
    }),
  );

  router.post(
    '/resend-verification-email',
    limiter(5),
    asyncHandler(async (request, response) => {
      const { email } = parseBody(resendVerificationEmailSchema, request.body);
      response
        .status(202)
        .json(await authService.resendVerificationEmail(email));
    }),
  );

  router.post(
    '/forgot-password',
    limiter(5),
    asyncHandler(async (request, response) => {
      const { email } = parseBody(forgotPasswordSchema, request.body);
      response.status(202).json(await authService.forgotPassword(email));
    }),
  );

  router.post(
    '/reset-password',
    limiter(5),
    asyncHandler(async (request, response) => {
      const input = parseBody(resetPasswordSchema, request.body);
      response.json(
        await authService.resetPassword(input.token, input.newPassword),
      );
    }),
  );

  return router;
}

function requireRequestUser(user: Express.Request['user']) {
  if (!user) {
    throw new AppError(
      401,
      'Authentication required',
      'AUTHENTICATION_REQUIRED',
    );
  }
  return user;
}
