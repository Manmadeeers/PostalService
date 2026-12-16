import { QueryFailedError, type DataSource } from 'typeorm';
import {
  PostOfficeSchema,
  type PostOffice,
} from '../../database/schemas/post-office.schema.js';
import { PostalItemSchema } from '../../database/schemas/postal-item.schema.js';
import { UserSchema } from '../../database/schemas/user.schema.js';
import { AppError } from '../../lib/app-error.js';
import type {
  CreateOfficeInput,
  OfficeFilters,
  UpdateOfficeInput,
} from './admin.schemas.js';

export class AdminOfficesService {
  constructor(private readonly dataSource: DataSource) {}

  async list(filters: OfficeFilters): Promise<PostOffice[]> {
    const query = this.dataSource
      .getRepository(PostOfficeSchema)
      .createQueryBuilder('office')
      .orderBy('office.postIndex', 'ASC');

    if (filters.postIndex) {
      query.andWhere('office.postIndex ILIKE :postIndex', {
        postIndex: `%${filters.postIndex}%`,
      });
    }
    if (filters.address) {
      query.andWhere('office.address ILIKE :address', {
        address: `%${filters.address}%`,
      });
    }
    if (filters.phone) {
      query.andWhere('office.phone ILIKE :phone', {
        phone: `%${filters.phone}%`,
      });
    }
    if (filters.city) {
      query.andWhere('office.city ILIKE :city', { city: `%${filters.city}%` });
    }
    if (filters.isWarehouse !== undefined) {
      query.andWhere('office.isWarehouse = :isWarehouse', {
        isWarehouse: filters.isWarehouse,
      });
    }
    return query.getMany();
  }

  async create(input: CreateOfficeInput): Promise<PostOffice> {
    try {
      if (input.isWarehouse) {
        await this.assertWarehouseCityAvailable(input.city);
      } else {
        await this.assertFirstOfficeIsWarehouse(input.city);
      }
      return await this.dataSource.getRepository(PostOfficeSchema).save({
        postIndex: input.postIndex,
        address: input.address,
        phone: null,
        city: input.city ?? null,
        isWarehouse: input.isWarehouse,
      });
    } catch (error: unknown) {
      this.rethrowUniqueIndex(error);
      throw error;
    }
  }

  async update(
    officeId: string,
    input: UpdateOfficeInput,
  ): Promise<PostOffice> {
    const repository = this.dataSource.getRepository(PostOfficeSchema);
    try {
      const currentOffice = await repository.findOneBy({ id: officeId });
      if (!currentOffice) throw this.officeNotFound();
      const nextIsWarehouse = input.isWarehouse ?? currentOffice.isWarehouse;
      const nextCity =
        input.city !== undefined ? input.city : currentOffice.city;
      if (nextIsWarehouse) {
        await this.assertWarehouseCityAvailable(nextCity, officeId);
      }
      if (input.isWarehouse === false) {
        const warehouseOperators = await this.dataSource
          .getRepository(UserSchema)
          .countBy({ officeId, role: 'warehouse_operator' });
        if (warehouseOperators > 0) {
          throw new AppError(
            400,
            'Cannot remove warehouse status while warehouse operators are assigned',
            'OFFICE_HAS_WAREHOUSE_OPERATORS',
          );
        }
      }
      const warehouseCityChanges =
        currentOffice.isWarehouse &&
        input.city !== undefined &&
        input.city !== currentOffice.city;
      if (input.isWarehouse === false || warehouseCityChanges) {
        const activeWarehouseItems = await this.dataSource
          .getRepository(PostalItemSchema)
          .createQueryBuilder('item')
          .innerJoin(
            'postal_item_statuses',
            'status',
            'status.code = item.current_status_code',
          )
          .where('item.warehouseOfficeId = :officeId', { officeId })
          .andWhere('status.is_final = false')
          .getCount();
        if (activeWarehouseItems > 0) {
          throw new AppError(
            400,
            'Cannot change warehouse configuration while active postal items are assigned',
            'OFFICE_HAS_ACTIVE_WAREHOUSE_ITEMS',
          );
        }
      }
      const result = await repository.update({ id: officeId }, input);
      if (!result.affected) throw this.officeNotFound();
    } catch (error: unknown) {
      this.rethrowUniqueIndex(error);
      throw error;
    }
    return repository.findOneByOrFail({ id: officeId });
  }

  async delete(officeId: string): Promise<{ deletedId: string }> {
    await this.dataSource.transaction(async (manager) => {
      const office = await manager
        .getRepository(PostOfficeSchema)
        .createQueryBuilder('office')
        .setLock('pessimistic_write')
        .where('office.id = :officeId', { officeId })
        .getOne();
      if (!office) throw this.officeNotFound();

      const linkedUsers = await manager
        .getRepository(UserSchema)
        .countBy({ officeId });
      if (linkedUsers > 0) {
        throw new AppError(
          400,
          'Cannot delete a post office assigned to operators',
          'OFFICE_HAS_OPERATORS',
        );
      }
      const linkedPostalItems = await manager
        .getRepository(PostalItemSchema)
        .createQueryBuilder('item')
        .where('item.originOfficeId = :officeId', { officeId })
        .orWhere('item.destinationOfficeId = :officeId', { officeId })
        .orWhere('item.warehouseOfficeId = :officeId', { officeId })
        .orWhere('item.currentOfficeId = :officeId', { officeId })
        .getCount();
      if (linkedPostalItems > 0) {
        throw new AppError(
          400,
          'Cannot delete a post office linked to postal items',
          'OFFICE_HAS_POSTAL_ITEMS',
        );
      }
      await manager.getRepository(PostOfficeSchema).delete({ id: officeId });
    });
    return { deletedId: officeId };
  }

  private rethrowUniqueIndex(error: unknown): void {
    if (error instanceof QueryFailedError) {
      const driverError = error.driverError as {
        code?: string;
        constraint?: string;
      };
      if (
        driverError.code === '23505' &&
        driverError.constraint === 'uq_post_offices_one_warehouse_per_city'
      ) {
        throw this.warehouseAlreadyExistsInCity();
      }
      if (
        driverError.code === '23514' &&
        driverError.constraint === 'chk_post_offices_warehouse_city'
      ) {
        throw this.warehouseCityRequired();
      }
      if (driverError.code === '23505') {
        throw new AppError(
          409,
          'Postal index must be unique',
          'POST_INDEX_ALREADY_EXISTS',
        );
      }
    }
  }

  private async assertWarehouseCityAvailable(
    city: string | null | undefined,
    excludedOfficeId?: string,
  ): Promise<void> {
    const normalizedCity = city?.trim();
    if (!normalizedCity) {
      throw this.warehouseCityRequired();
    }
    const query = this.dataSource
      .getRepository(PostOfficeSchema)
      .createQueryBuilder('office')
      .where('office.isWarehouse = true')
      .andWhere('LOWER(BTRIM(office.city)) = LOWER(BTRIM(:city))', {
        city: normalizedCity,
      });
    if (excludedOfficeId) {
      query.andWhere('office.id != :excludedOfficeId', { excludedOfficeId });
    }
    if (await query.getExists()) {
      throw this.warehouseAlreadyExistsInCity();
    }
  }

  private async assertFirstOfficeIsWarehouse(
    city: string | null | undefined,
  ): Promise<void> {
    const normalizedCity = city?.trim();
    if (!normalizedCity) return;

    const cityAlreadyHasOffice = await this.dataSource
      .getRepository(PostOfficeSchema)
      .createQueryBuilder('office')
      .where('LOWER(BTRIM(office.city)) = LOWER(BTRIM(:city))', {
        city: normalizedCity,
      })
      .getExists();

    if (!cityAlreadyHasOffice) {
      throw new AppError(
        409,
        'The first post office in a city must be marked as a warehouse',
        'FIRST_OFFICE_MUST_BE_WAREHOUSE',
      );
    }
  }

  private warehouseCityRequired() {
    return new AppError(
      400,
      'A warehouse must have a city',
      'WAREHOUSE_CITY_REQUIRED',
    );
  }

  private warehouseAlreadyExistsInCity() {
    return new AppError(
      409,
      'A warehouse already exists in this city',
      'WAREHOUSE_ALREADY_EXISTS_IN_CITY',
    );
  }

  private officeNotFound() {
    return new AppError(404, 'Post office not found', 'OFFICE_NOT_FOUND');
  }
}
