import { QueryFailedError, type DataSource } from 'typeorm';
import { PostOfficeSchema } from '../../database/schemas/post-office.schema.js';
import { UserSchema } from '../../database/schemas/user.schema.js';
import { AppError } from '../../lib/app-error.js';
import { hashPassword } from '../../lib/password.js';
import type {
  CreateOperatorInput,
  OperatorFilters,
  UpdateOperatorInput,
} from './admin.schemas.js';
import { AdminUsersService, type AdminUser } from './admin-users.service.js';

export class AdminOperatorsService {
  private readonly users: AdminUsersService;

  constructor(private readonly dataSource: DataSource) {
    this.users = new AdminUsersService(dataSource);
  }

  list(filters: OperatorFilters): Promise<AdminUser[]> {
    return this.users.list({ ...filters, role: 'operator' });
  }

  async create(input: CreateOperatorInput): Promise<AdminUser> {
    const passwordHash = await hashPassword(input.password);

    try {
      const operator = await this.dataSource.transaction(async (manager) => {
        if (
          input.officeId &&
          !(await manager
            .getRepository(PostOfficeSchema)
            .existsBy({ id: input.officeId }))
        ) {
          throw new AppError(404, 'Post office not found', 'OFFICE_NOT_FOUND');
        }

        return manager.getRepository(UserSchema).save({
          email: input.email,
          passwordHash,
          emailVerifiedAt: new Date(),
          role: 'operator',
          fullName: input.fullName,
          address: input.address ?? null,
          phone: input.phone ?? null,
          officeId: input.officeId ?? null,
        });
      });
      return this.users.findOne(operator.id);
    } catch (error: unknown) {
      this.rethrowUniqueEmail(error);
      throw error;
    }
  }

  async update(
    operatorId: string,
    input: UpdateOperatorInput,
  ): Promise<AdminUser> {
    try {
      await this.dataSource.transaction(async (manager) => {
        const operator = await manager
          .getRepository(UserSchema)
          .createQueryBuilder('user')
          .setLock('pessimistic_write')
          .where('user.id = :operatorId', { operatorId })
          .getOne();

        if (!operator || operator.role !== 'operator') {
          throw this.operatorNotFound();
        }
        if (
          input.officeId &&
          !(await manager
            .getRepository(PostOfficeSchema)
            .existsBy({ id: input.officeId }))
        ) {
          throw new AppError(404, 'Post office not found', 'OFFICE_NOT_FOUND');
        }

        await manager.getRepository(UserSchema).update(
          { id: operator.id },
          {
            ...(input.email !== undefined ? { email: input.email } : {}),
            ...(input.fullName !== undefined
              ? { fullName: input.fullName }
              : {}),
            ...(input.address !== undefined ? { address: input.address } : {}),
            ...(input.phone !== undefined ? { phone: input.phone } : {}),
            ...(input.officeId !== undefined
              ? { officeId: input.officeId }
              : {}),
          },
        );
      });
    } catch (error: unknown) {
      this.rethrowUniqueEmail(error);
      throw error;
    }

    return this.users.findOne(operatorId);
  }

  async delete(
    actorId: string,
    operatorId: string,
  ): Promise<{ deletedId: string }> {
    return this.users.delete(actorId, operatorId, 'operator');
  }

  private rethrowUniqueEmail(error: unknown): void {
    if (!(error instanceof QueryFailedError)) return;
    const driverError = error.driverError as { code?: string };
    if (driverError.code === '23505') {
      throw new AppError(
        409,
        'An account with this email already exists',
        'EMAIL_ALREADY_REGISTERED',
      );
    }
  }

  private operatorNotFound() {
    return new AppError(404, 'Operator not found', 'OPERATOR_NOT_FOUND');
  }
}
