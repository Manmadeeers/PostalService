import { QueryFailedError, type DataSource, type EntityManager } from 'typeorm';
import { PostOfficeSchema } from '../../database/schemas/post-office.schema.js';
import {
  OPERATOR_ROLES,
  UserSchema,
  type OperatorRole,
} from '../../database/schemas/user.schema.js';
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

  async list(filters: OperatorFilters): Promise<AdminUser[]> {
    const operators = await Promise.all(
      OPERATOR_ROLES.map((role) => this.users.list({ ...filters, role })),
    );
    return operators
      .flat()
      .sort(
        (left, right) => right.createdAt.getTime() - left.createdAt.getTime(),
      );
  }

  async create(input: CreateOperatorInput): Promise<AdminUser> {
    const passwordHash = await hashPassword(input.password);

    try {
      const operator = await this.dataSource.transaction(async (manager) => {
        await this.assertOfficeAssignment(manager, input.officeId, input.role);

        return manager.getRepository(UserSchema).save({
          email: input.email,
          passwordHash,
          emailVerifiedAt: new Date(),
          role: input.role,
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

        if (
          !operator ||
          !OPERATOR_ROLES.includes(operator.role as OperatorRole)
        ) {
          throw this.operatorNotFound();
        }
        const role = input.role ?? (operator.role as OperatorRole);
        const officeId =
          input.officeId !== undefined ? input.officeId : operator.officeId;
        await this.assertOfficeAssignment(manager, officeId, role);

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
            ...(input.role !== undefined ? { role: input.role } : {}),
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
    return this.users.delete(actorId, operatorId, [...OPERATOR_ROLES]);
  }

  private async assertOfficeAssignment(
    manager: EntityManager,
    officeId: string | null | undefined,
    role: OperatorRole,
  ): Promise<void> {
    if (!officeId) return;
    const office = await manager
      .getRepository(PostOfficeSchema)
      .findOneBy({ id: officeId });
    if (!office) {
      throw new AppError(404, 'Post office not found', 'OFFICE_NOT_FOUND');
    }
    if (role === 'warehouse_operator' && !office.isWarehouse) {
      throw new AppError(
        400,
        'Warehouse operators can only be assigned to warehouse-enabled post offices',
        'WAREHOUSE_OPERATOR_REQUIRES_WAREHOUSE',
      );
    }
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
