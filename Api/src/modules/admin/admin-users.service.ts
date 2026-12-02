import { QueryFailedError, type DataSource, type EntityManager } from 'typeorm';
import { AuthSessionSchema } from '../../database/schemas/auth-session.schema.js';
import { PostalItemEventSchema } from '../../database/schemas/postal-item-event.schema.js';
import { PostalItemSchema } from '../../database/schemas/postal-item.schema.js';
import {
  UserSchema,
  isOperatorRole,
  type User,
  type UserRole,
} from '../../database/schemas/user.schema.js';
import { AppError } from '../../lib/app-error.js';
import { hashPassword } from '../../lib/password.js';
import { PostOfficeSchema } from '../../database/schemas/post-office.schema.js';
import type { UserFilters } from './admin.schemas.js';

export interface AdminUser {
  id: string;
  email: string;
  emailVerified: boolean;
  role: UserRole;
  fullName: string | null;
  address: string | null;
  phone: string | null;
  officeId: string | null;
  officePostIndex: string | null;
  officeAddress: string | null;
  createdAt: Date;
}

export class AdminUsersService {
  constructor(private readonly dataSource: DataSource) {}

  async list(filters: UserFilters): Promise<AdminUser[]> {
    const query = this.dataSource
      .getRepository(UserSchema)
      .createQueryBuilder('user')
      .leftJoin('post_offices', 'office', 'office.id = user.officeId')
      .addSelect('office.postIndex', 'office_post_index')
      .addSelect('office.address', 'office_address')
      .orderBy('user.createdAt', 'DESC');

    if (filters.role) {
      query.andWhere('user.role = :role', { role: filters.role });
    }
    if (filters.email) {
      query.andWhere('user.email ILIKE :email', {
        email: `%${filters.email}%`,
      });
    }
    if (filters.name) {
      query.andWhere('user.fullName ILIKE :name', {
        name: `%${filters.name}%`,
      });
    }

    const { entities, raw } = await query.getRawAndEntities<{
      office_post_index: string | null;
      office_address: string | null;
    }>();

    return entities.map((user, index) =>
      this.toAdminUser(
        user,
        raw[index]?.office_post_index ?? null,
        raw[index]?.office_address ?? null,
      ),
    );
  }

  async updateEmail(userId: string, email: string): Promise<AdminUser> {
    try {
      await this.dataSource
        .getRepository(UserSchema)
        .update({ id: userId }, { email });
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
    return this.findOne(userId);
  }

  async updatePassword(
    userId: string,
    password: string,
  ): Promise<{ message: string }> {
    const repository = this.dataSource.getRepository(UserSchema);
    if (!(await repository.existsBy({ id: userId }))) {
      throw this.userNotFound();
    }
    await repository.update(
      { id: userId },
      { passwordHash: await hashPassword(password) },
    );
    await this.dataSource
      .getRepository(AuthSessionSchema)
      .update({ userId }, { revokedAt: new Date() });
    return { message: 'Password updated and active sessions revoked' };
  }

  async updateRole(
    actorId: string,
    userId: string,
    role: UserRole,
  ): Promise<AdminUser> {
    await this.dataSource.transaction(async (manager) => {
      const user = await this.lockUser(manager, userId);
      if (user.id === actorId && role !== 'admin') {
        throw new AppError(
          400,
          'You cannot demote your own admin account',
          'CANNOT_DEMOTE_SELF',
        );
      }
      if (user.role === 'admin' && role !== 'admin') {
        await this.assertAnotherAdminExists(manager, user.id);
      }
      let officeId = isOperatorRole(role) ? user.officeId : null;
      if (role === 'warehouse_operator' && officeId) {
        const office = await manager
          .getRepository(PostOfficeSchema)
          .findOneBy({ id: officeId });
        if (!office?.isWarehouse) officeId = null;
      }
      await manager
        .getRepository(UserSchema)
        .update({ id: user.id }, { role, officeId });
    });
    return this.findOne(userId);
  }

  async assignOffice(
    userId: string,
    officeId: string | null,
  ): Promise<AdminUser> {
    const user = await this.dataSource
      .getRepository(UserSchema)
      .findOneBy({ id: userId });
    if (!user) throw this.userNotFound();
    if (!isOperatorRole(user.role)) {
      throw new AppError(
        400,
        'Only operators can be assigned to post offices or warehouses',
        'OFFICE_REQUIRES_OPERATOR',
      );
    }
    if (officeId) {
      const office = await this.dataSource
        .getRepository(PostOfficeSchema)
        .findOneBy({ id: officeId });
      if (!office) {
        throw new AppError(404, 'Post office not found', 'OFFICE_NOT_FOUND');
      }
      if (user.role === 'warehouse_operator' && !office.isWarehouse) {
        throw new AppError(
          400,
          'Warehouse operators can only be assigned to warehouse-enabled post offices',
          'WAREHOUSE_OPERATOR_REQUIRES_WAREHOUSE',
        );
      }
    }
    await this.dataSource
      .getRepository(UserSchema)
      .update({ id: userId }, { officeId });
    return this.findOne(userId);
  }

  async delete(
    actorId: string,
    userId: string,
    expectedRole?: UserRole | UserRole[],
  ): Promise<{ deletedId: string }> {
    await this.dataSource.transaction(async (manager) => {
      const user = await this.lockUser(manager, userId);
      if (
        expectedRole &&
        !(Array.isArray(expectedRole)
          ? expectedRole.includes(user.role)
          : user.role === expectedRole)
      ) {
        throw new AppError(404, 'Operator not found', 'OPERATOR_NOT_FOUND');
      }
      if (user.id === actorId) {
        throw new AppError(
          400,
          'You cannot delete your own account',
          'CANNOT_DELETE_SELF',
        );
      }
      if (user.role === 'admin') {
        await this.assertAnotherAdminExists(manager, user.id);
      }
      const sentPostalItems = await manager
        .getRepository(PostalItemSchema)
        .countBy({ senderId: user.id });
      if (sentPostalItems > 0) {
        throw new AppError(
          400,
          'Cannot delete a user who has sent postal items',
          'USER_HAS_POSTAL_ITEMS',
        );
      }
      const trackingEvents = await manager
        .getRepository(PostalItemEventSchema)
        .countBy({ actorUserId: user.id });
      if (trackingEvents > 0) {
        throw new AppError(
          400,
          'Cannot delete an operator linked to tracking history',
          'USER_HAS_TRACKING_EVENTS',
        );
      }
      await manager.getRepository(UserSchema).delete({ id: user.id });
    });
    return { deletedId: userId };
  }

  async findOne(userId: string): Promise<AdminUser> {
    const users = await this.list({});
    const user = users.find((candidate) => candidate.id === userId);
    if (!user) throw this.userNotFound();
    return user;
  }

  private async lockUser(
    manager: EntityManager,
    userId: string,
  ): Promise<User> {
    const user = await manager
      .getRepository(UserSchema)
      .createQueryBuilder('user')
      .setLock('pessimistic_write')
      .where('user.id = :userId', { userId })
      .getOne();
    if (!user) throw this.userNotFound();
    return user;
  }

  private async assertAnotherAdminExists(
    manager: EntityManager,
    userId: string,
  ) {
    const count = await manager
      .getRepository(UserSchema)
      .createQueryBuilder('user')
      .where('user.role = :role', { role: 'admin' })
      .andWhere('user.id != :userId', { userId })
      .getCount();
    if (count === 0) {
      throw new AppError(
        400,
        'The last administrator cannot be demoted or deleted',
        'LAST_ADMIN_REQUIRED',
      );
    }
  }

  private toAdminUser(
    user: User,
    officePostIndex: string | null,
    officeAddress: string | null,
  ): AdminUser {
    return {
      id: user.id,
      email: user.email,
      emailVerified: user.emailVerifiedAt !== null,
      role: user.role,
      fullName: user.fullName,
      address: user.address,
      phone: user.phone,
      officeId: user.officeId,
      officePostIndex,
      officeAddress,
      createdAt: user.createdAt,
    };
  }

  private userNotFound() {
    return new AppError(404, 'User not found', 'USER_NOT_FOUND');
  }

  private isUniqueEmailViolation(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) return false;
    const driverError = error.driverError as { code?: string };
    return driverError.code === '23505';
  }
}
