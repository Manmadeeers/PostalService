import { randomBytes } from 'node:crypto';
import {
  IsNull,
  Not,
  QueryFailedError,
  type DataSource,
  type EntityManager,
  type SelectQueryBuilder,
} from 'typeorm';
import { PostOfficeSchema } from '../../database/schemas/post-office.schema.js';
import { PostalItemEventSchema } from '../../database/schemas/postal-item-event.schema.js';
import type { PostalItemStatusCode } from '../../database/schemas/postal-item-status.schema.js';
import { PostalItemTypeSchema } from '../../database/schemas/postal-item-type.schema.js';
import {
  PostalItemSchema,
  type PostalItem,
  type PostalItemPaymentMethod,
} from '../../database/schemas/postal-item.schema.js';
import { UserSchema } from '../../database/schemas/user.schema.js';
import { AppError } from '../../lib/app-error.js';
import type { RequestUser } from '../auth/auth.types.js';
import { canTransitionPostalItemStatus } from './postal-item-status.js';
import type {
  CreatePostalItemInput,
  CreateOperatorPostalItemInput,
  PostalItemListQuery,
} from './postal-items.schemas.js';
import { ContractorAssignmentService } from '../contractors/assignment.service.js';

interface PostalItemRow {
  id: string;
  trackingNumber: string;
  itemTypeId: string;
  itemTypeCode: string;
  itemTypeName: string;
  senderId: string;
  recipientUserId: string | null;
  senderFullName: string;
  senderEmail: string;
  senderAddress: string | null;
  senderPhone: string | null;
  recipientFullName: string;
  recipientEmail: string | null;
  recipientAddress: string;
  recipientPhone: string | null;
  weightGrams: number;
  declaredValue: string;
  paymentMethod: PostalItemPaymentMethod;
  currentStatusCode: PostalItemStatusCode;
  currentStatusName: string;
  currentStatusIsFinal: boolean;
  originOfficeId: string;
  originPostIndex: string;
  originAddress: string;
  destinationOfficeId: string;
  destinationPostIndex: string;
  destinationAddress: string;
  warehouseOfficeId: string | null;
  warehousePostIndex: string | null;
  warehouseAddress: string | null;
  currentOfficeId: string;
  currentPostIndex: string;
  currentOfficeAddress: string;
  createdAt: Date;
  updatedAt: Date;
  contractorId: string | null;
  contractorFlightId: string | null;
  carrierStatus: PostalItem['carrierStatus'];
  carrierReward: string | null;
  clientShippingCost: string | null;
  estimatedDeliveryAt: Date | null;
  flightNumber: string | null;
  flightDepartureAt: Date | null;
  flightArrivalAt: Date | null;
  contractorOrganizationName: string | null;
}

interface PostalItemEventRow {
  id: string;
  statusCode: PostalItemStatusCode;
  statusName: string;
  statusIsFinal: boolean;
  officeId: string | null;
  postIndex: string | null;
  officeAddress: string | null;
  actorName: string | null;
  comment: string | null;
  createdAt: Date;
}

export class PostalItemsService {
  private readonly assignments = new ContractorAssignmentService();
  constructor(private readonly dataSource: DataSource) {}

  async listTypes() {
    return this.dataSource.getRepository(PostalItemTypeSchema).find({
      where: { isActive: true },
      order: { name: 'ASC' },
    });
  }

  async listPostOffices() {
    return this.dataSource.getRepository(PostOfficeSchema).find({
      order: { postIndex: 'ASC' },
    });
  }

  async create(user: RequestUser, input: CreatePostalItemInput) {
    this.validateSender(user);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const itemId = await this.dataSource.transaction((manager) =>
          this.createInTransaction(manager, user, input),
        );
        return this.getAuthorizedItem(user.id, itemId);
      } catch (error: unknown) {
        if (this.isTrackingNumberCollision(error) && attempt < 4) {
          continue;
        }
        throw error;
      }
    }

    throw new AppError(
      503,
      'Unable to generate a tracking number',
      'TRACKING_NUMBER_GENERATION_FAILED',
    );
  }

  async createForOperator(
    operator: RequestUser,
    input: CreateOperatorPostalItemInput,
  ): Promise<string> {
    const creation = await this.resolveOperatorCreation(operator, input);
    return this.dataSource.transaction((manager) =>
      this.createInTransaction(
        manager,
        creation.sender,
        creation.input,
        operator.id,
        'Postal item registered by post office operator',
      ),
    );
  }

  async quote(user: RequestUser, input: CreatePostalItemInput) {
    this.validateSender(user);
    return this.quoteCreation(input);
  }

  async quoteForOperator(
    operator: RequestUser,
    input: CreateOperatorPostalItemInput,
  ) {
    const creation = await this.resolveOperatorCreation(operator, input);
    return this.quoteCreation(creation.input);
  }

  private async quoteCreation(input: CreatePostalItemInput) {
    return this.dataSource.transaction(async (manager) => {
      await this.validateCreation(manager, input);
      return this.assignments.quote(manager, input);
    });
  }

  private validateSender(user: RequestUser) {
    if (!user.fullName) {
      throw new AppError(
        422,
        'Complete your full name before creating a postal item',
        'SENDER_PROFILE_INCOMPLETE',
      );
    }
  }

  private async resolveOperatorCreation(
    operator: RequestUser,
    input: CreateOperatorPostalItemInput,
  ) {
    if (operator.role !== 'operator') {
      throw new AppError(
        403,
        'Warehouse operators cannot register postal items',
        'REGULAR_OPERATOR_REQUIRED',
      );
    }
    if (!operator.officeId) {
      throw new AppError(
        403,
        'An assigned post office is required for operator access',
        'OPERATOR_OFFICE_REQUIRED',
      );
    }
    const sender = await this.dataSource.getRepository(UserSchema).findOneBy({
      email: input.senderEmail,
      role: 'client',
      emailVerifiedAt: Not(IsNull()),
    });
    if (!sender || !sender.fullName) {
      throw new AppError(
        404,
        'A verified client with a completed profile was not found',
        'SENDER_CLIENT_NOT_FOUND',
      );
    }
    const { senderEmail: _senderEmail, ...postalInput } = input;
    return {
      sender,
      input: { ...postalInput, originOfficeId: operator.officeId },
    };
  }

  async list(userId: string, filters: PostalItemListQuery) {
    await this.synchronizeCarrierAssignments();
    const query = this.createItemQuery();

    if (filters.scope === 'sent') {
      query.where('item.senderId = :userId', { userId });
    } else if (filters.scope === 'received') {
      query.where('item.recipientUserId = :userId', { userId });
    } else {
      query.where(
        '(item.senderId = :userId OR item.recipientUserId = :userId)',
        { userId },
      );
    }

    if (filters.status) {
      query.andWhere('item.currentStatusCode = :status', {
        status: filters.status,
      });
    }
    if (filters.tracking) {
      query.andWhere('item.trackingNumber ILIKE :tracking', {
        tracking: `%${filters.tracking}%`,
      });
    }

    const total = await query.clone().getCount();
    const rows = await query
      .orderBy('item.createdAt', 'DESC')
      .addOrderBy('item.id', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getRawMany<PostalItemRow>();

    return {
      items: rows.map((row) => this.toPrivateItem(row, userId)),
      pagination: {
        page: filters.page,
        limit: filters.limit,
        total,
        pages: total === 0 ? 0 : Math.ceil(total / filters.limit),
      },
    };
  }

  async getAuthorizedItem(userId: string, itemId: string) {
    await this.synchronizeCarrierAssignments();
    const row = await this.createItemQuery()
      .where('item.id = :itemId', { itemId })
      .andWhere('(item.senderId = :userId OR item.recipientUserId = :userId)', {
        userId,
      })
      .getRawOne<PostalItemRow>();

    if (!row) {
      throw this.itemNotFound();
    }

    return {
      item: this.toPrivateItem(row, userId),
      history: await this.getHistory(itemId, true),
    };
  }

  async cancel(userId: string, itemId: string) {
    await this.dataSource.transaction(async (manager) => {
      const item = await manager
        .getRepository(PostalItemSchema)
        .createQueryBuilder('item')
        .setLock('pessimistic_write')
        .where('item.id = :itemId', { itemId })
        .getOne();

      if (!item) {
        throw this.itemNotFound();
      }
      if (item.senderId !== userId) {
        if (item.recipientUserId === userId) {
          throw new AppError(
            403,
            'Only the sender can cancel this postal item',
            'ONLY_SENDER_CAN_CANCEL',
          );
        }
        throw this.itemNotFound();
      }
      if (!canTransitionPostalItemStatus(item.currentStatusCode, 'cancelled')) {
        throw new AppError(
          409,
          `A postal item in ${item.currentStatusCode} status cannot be cancelled`,
          'POSTAL_ITEM_CANNOT_BE_CANCELLED',
        );
      }

      await manager.getRepository(PostalItemSchema).update(
        { id: item.id },
        {
          currentStatusCode: 'cancelled',
          carrierStatus: item.contractorId ? 'cancelled' : null,
          updatedAt: new Date(),
        },
      );
      await manager.getRepository(PostalItemEventSchema).save({
        postalItemId: item.id,
        statusCode: 'cancelled',
        officeId: item.currentOfficeId,
        actorUserId: userId,
        comment: 'Cancelled by sender',
      });
    });

    return this.getAuthorizedItem(userId, itemId);
  }

  async track(trackingNumber: string) {
    await this.synchronizeCarrierAssignments();
    const row = await this.createItemQuery()
      .where('item.trackingNumber = :trackingNumber', { trackingNumber })
      .getRawOne<PostalItemRow>();

    if (!row) {
      throw this.itemNotFound();
    }

    const history = await this.getHistory(row.id, false);
    return {
      trackingNumber: row.trackingNumber,
      type: {
        code: row.itemTypeCode,
        name: row.itemTypeName,
      },
      status: {
        code: row.currentStatusCode,
        name: row.currentStatusName,
        isFinal: row.currentStatusIsFinal,
      },
      originOffice: {
        postIndex: row.originPostIndex,
      },
      destinationOffice: {
        postIndex: row.destinationPostIndex,
      },
      warehouseOffice: row.warehouseOfficeId
        ? { postIndex: row.warehousePostIndex }
        : null,
      currentOffice: {
        postIndex: row.currentPostIndex,
      },
      createdAt: toIsoString(row.createdAt),
      updatedAt: toIsoString(row.updatedAt),
      history,
    };
  }

  private async validateCreation(
    manager: EntityManager,
    input: CreatePostalItemInput,
  ) {
    const itemType = await manager
      .getRepository(PostalItemTypeSchema)
      .findOneBy({ id: input.itemTypeId, isActive: true });
    if (!itemType) {
      throw new AppError(
        404,
        'Postal item type not found',
        'POSTAL_ITEM_TYPE_NOT_FOUND',
      );
    }

    const originOffice = await manager
      .getRepository(PostOfficeSchema)
      .findOneBy({ id: input.originOfficeId });
    if (!originOffice) {
      throw new AppError(
        404,
        'Origin post office not found',
        'ORIGIN_OFFICE_NOT_FOUND',
      );
    }
    const destinationOffice = await manager
      .getRepository(PostOfficeSchema)
      .findOneBy({ id: input.destinationOfficeId });
    if (!destinationOffice) {
      throw new AppError(
        404,
        'Destination post office not found',
        'DESTINATION_OFFICE_NOT_FOUND',
      );
    }
    if (originOffice.id === destinationOffice.id) {
      throw new AppError(
        422,
        'Origin and destination post offices must be different',
        'POSTAL_ITEM_ROUTE_MUST_DIFFER',
      );
    }
    return { itemType, originOffice, destinationOffice };
  }

  private async createInTransaction(
    manager: EntityManager,
    user: Pick<RequestUser, 'id' | 'email' | 'fullName' | 'address' | 'phone'>,
    input: CreatePostalItemInput,
    actorUserId = user.id,
    creationComment = 'Postal item created by client',
  ): Promise<string> {
    const { itemType, originOffice, destinationOffice } =
      await this.validateCreation(manager, input);
    const recipientUser = input.recipient.email
      ? await manager.getRepository(UserSchema).findOneBy({
          email: input.recipient.email,
          emailVerifiedAt: Not(IsNull()),
        })
      : null;

    const item = await manager.getRepository(PostalItemSchema).save({
      trackingNumber: createTrackingNumber(),
      itemTypeId: itemType.id,
      senderId: user.id,
      recipientUserId: recipientUser?.id ?? null,
      senderFullName: user.fullName!,
      senderEmail: user.email,
      senderAddress: user.address,
      senderPhone: user.phone,
      recipientFullName: input.recipient.fullName,
      recipientEmail: input.recipient.email,
      recipientAddress: input.recipient.address,
      recipientPhone: input.recipient.phone,
      weightGrams: input.weightGrams,
      declaredValue: input.declaredValue.toFixed(2),
      paymentMethod: input.paymentMethod,
      originOfficeId: originOffice.id,
      destinationOfficeId: destinationOffice.id,
      warehouseOfficeId: null,
      currentOfficeId: originOffice.id,
      currentStatusCode: 'created',
    });

    await manager.getRepository(PostalItemEventSchema).save({
      postalItemId: item.id,
      statusCode: 'created',
      officeId: originOffice.id,
      actorUserId,
      comment: creationComment,
    });

    await this.assignments.assignNewPostalItem(
      manager,
      item,
      false,
      false,
      input.confirmedQuote,
    );

    return item.id;
  }

  private createItemQuery(): SelectQueryBuilder<PostalItem> {
    return this.dataSource
      .getRepository(PostalItemSchema)
      .createQueryBuilder('item')
      .innerJoin(
        'postal_item_types',
        'itemType',
        'itemType.id = item.item_type_id',
      )
      .leftJoin(
        'contractor_flights',
        'carrierFlight',
        'carrierFlight.id = item.contractor_flight_id',
      )
      .leftJoin('contractors', 'carrier', 'carrier.id = item.contractor_id')
      .innerJoin(
        'postal_item_statuses',
        'itemStatus',
        'itemStatus.code = item.current_status_code',
      )
      .innerJoin(
        'post_offices',
        'originOffice',
        'originOffice.id = item.origin_office_id',
      )
      .innerJoin(
        'post_offices',
        'destinationOffice',
        'destinationOffice.id = item.destination_office_id',
      )
      .leftJoin(
        'post_offices',
        'warehouseOffice',
        'warehouseOffice.id = item.warehouse_office_id',
      )
      .innerJoin(
        'post_offices',
        'currentOffice',
        'currentOffice.id = item.current_office_id',
      )
      .select('item.id', 'id')
      .addSelect('item.trackingNumber', 'trackingNumber')
      .addSelect('item.itemTypeId', 'itemTypeId')
      .addSelect('itemType.code', 'itemTypeCode')
      .addSelect('itemType.name', 'itemTypeName')
      .addSelect('item.senderId', 'senderId')
      .addSelect('item.recipientUserId', 'recipientUserId')
      .addSelect('item.senderFullName', 'senderFullName')
      .addSelect('item.senderEmail', 'senderEmail')
      .addSelect('item.senderAddress', 'senderAddress')
      .addSelect('item.senderPhone', 'senderPhone')
      .addSelect('item.recipientFullName', 'recipientFullName')
      .addSelect('item.recipientEmail', 'recipientEmail')
      .addSelect('item.recipientAddress', 'recipientAddress')
      .addSelect('item.recipientPhone', 'recipientPhone')
      .addSelect('item.weightGrams', 'weightGrams')
      .addSelect('item.declaredValue', 'declaredValue')
      .addSelect('item.paymentMethod', 'paymentMethod')
      .addSelect('item.currentStatusCode', 'currentStatusCode')
      .addSelect('itemStatus.name', 'currentStatusName')
      .addSelect('itemStatus.is_final', 'currentStatusIsFinal')
      .addSelect('item.originOfficeId', 'originOfficeId')
      .addSelect('originOffice.post_index', 'originPostIndex')
      .addSelect('originOffice.address', 'originAddress')
      .addSelect('item.destinationOfficeId', 'destinationOfficeId')
      .addSelect('destinationOffice.post_index', 'destinationPostIndex')
      .addSelect('destinationOffice.address', 'destinationAddress')
      .addSelect('item.warehouseOfficeId', 'warehouseOfficeId')
      .addSelect('warehouseOffice.post_index', 'warehousePostIndex')
      .addSelect('warehouseOffice.address', 'warehouseAddress')
      .addSelect('item.currentOfficeId', 'currentOfficeId')
      .addSelect('currentOffice.post_index', 'currentPostIndex')
      .addSelect('currentOffice.address', 'currentOfficeAddress')
      .addSelect('item.createdAt', 'createdAt')
      .addSelect('item.updatedAt', 'updatedAt')
      .addSelect('item.contractorId', 'contractorId')
      .addSelect('item.contractorFlightId', 'contractorFlightId')
      .addSelect('item.carrierStatus', 'carrierStatus')
      .addSelect('item.carrierReward', 'carrierReward')
      .addSelect('item.clientShippingCost', 'clientShippingCost')
      .addSelect('item.estimatedDeliveryAt', 'estimatedDeliveryAt')
      .addSelect('carrierFlight.flight_number', 'flightNumber')
      .addSelect('carrierFlight.departure_at', 'flightDepartureAt')
      .addSelect('carrierFlight.arrival_at', 'flightArrivalAt')
      .addSelect('carrier.organization_name', 'contractorOrganizationName');
  }

  private async getHistory(itemId: string, includePrivateDetails: boolean) {
    const rows = await this.dataSource
      .getRepository(PostalItemEventSchema)
      .createQueryBuilder('event')
      .innerJoin(
        'postal_item_statuses',
        'eventStatus',
        'eventStatus.code = event.status_code',
      )
      .leftJoin(
        'post_offices',
        'eventOffice',
        'eventOffice.id = event.office_id',
      )
      .leftJoin('users', 'actor', 'actor.id = event.actor_user_id')
      .select('event.id', 'id')
      .addSelect('event.statusCode', 'statusCode')
      .addSelect('eventStatus.name', 'statusName')
      .addSelect('eventStatus.is_final', 'statusIsFinal')
      .addSelect('event.officeId', 'officeId')
      .addSelect('eventOffice.post_index', 'postIndex')
      .addSelect('eventOffice.address', 'officeAddress')
      .addSelect('actor.full_name', 'actorName')
      .addSelect('event.comment', 'comment')
      .addSelect('event.createdAt', 'createdAt')
      .where('event.postalItemId = :itemId', { itemId })
      .orderBy('event.createdAt', 'ASC')
      .addOrderBy('event.id', 'ASC')
      .getRawMany<PostalItemEventRow>();

    return rows.map((row) => ({
      id: row.id,
      status: {
        code: row.statusCode,
        name: row.statusName,
        isFinal: row.statusIsFinal,
      },
      office: row.postIndex
        ? {
            postIndex: row.postIndex,
            ...(includePrivateDetails
              ? { id: row.officeId, address: row.officeAddress }
              : {}),
          }
        : null,
      ...(includePrivateDetails
        ? { actorName: row.actorName, comment: row.comment }
        : {}),
      createdAt: toIsoString(row.createdAt),
    }));
  }

  private toPrivateItem(row: PostalItemRow, userId: string) {
    return {
      id: row.id,
      trackingNumber: row.trackingNumber,
      scope:
        row.senderId === userId ? ('sent' as const) : ('received' as const),
      type: {
        id: row.itemTypeId,
        code: row.itemTypeCode,
        name: row.itemTypeName,
      },
      status: {
        code: row.currentStatusCode,
        name: row.currentStatusName,
        isFinal: row.currentStatusIsFinal,
      },
      weightGrams: Number(row.weightGrams),
      declaredValue: row.declaredValue,
      paymentMethod: row.paymentMethod,
      sender: {
        userId: row.senderId,
        fullName: row.senderFullName,
        email: row.senderEmail,
        address: row.senderAddress,
        phone: row.senderPhone,
      },
      recipient: {
        userId: row.recipientUserId,
        fullName: row.recipientFullName,
        email: row.recipientEmail,
        address: row.recipientAddress,
        phone: row.recipientPhone,
      },
      originOffice: {
        id: row.originOfficeId,
        postIndex: row.originPostIndex,
        address: row.originAddress,
      },
      destinationOffice: {
        id: row.destinationOfficeId,
        postIndex: row.destinationPostIndex,
        address: row.destinationAddress,
      },
      warehouseOffice: row.warehouseOfficeId
        ? {
            id: row.warehouseOfficeId,
            postIndex: row.warehousePostIndex,
            address: row.warehouseAddress,
          }
        : null,
      currentOffice: {
        id: row.currentOfficeId,
        postIndex: row.currentPostIndex,
        address: row.currentOfficeAddress,
      },
      carrierAssignment: row.contractorId
        ? {
            contractorId: row.contractorId,
            organizationName: row.contractorOrganizationName,
            flightId: row.contractorFlightId,
            flightNumber: row.flightNumber,
            status: row.carrierStatus,
            reward: row.carrierReward,
            shippingCost: row.clientShippingCost,
            departureAt: row.flightDepartureAt
              ? toIsoString(row.flightDepartureAt)
              : null,
            arrivalAt: row.flightArrivalAt
              ? toIsoString(row.flightArrivalAt)
              : null,
            estimatedDeliveryAt: row.estimatedDeliveryAt
              ? toIsoString(row.estimatedDeliveryAt)
              : null,
          }
        : null,
      createdAt: toIsoString(row.createdAt),
      updatedAt: toIsoString(row.updatedAt),
    };
  }

  private itemNotFound() {
    return new AppError(404, 'Postal item not found', 'POSTAL_ITEM_NOT_FOUND');
  }

  private async synchronizeCarrierAssignments(): Promise<void> {
    await this.dataSource.transaction((manager) =>
      this.assignments.reassignMissedPostalItems(manager),
    );
  }

  private isTrackingNumberCollision(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) {
      return false;
    }
    const driverError = error.driverError as {
      code?: string;
      constraint?: string;
    };
    return (
      driverError.code === '23505' &&
      driverError.constraint === 'uq_postal_items_tracking_number'
    );
  }
}

const TRACKING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function createTrackingNumber(): string {
  const random = randomBytes(12);
  const suffix = Array.from(
    random,
    (byte) => TRACKING_ALPHABET[byte & 31],
  ).join('');
  return `PS${suffix}`;
}

function toIsoString(value: Date): string {
  return new Date(value).toISOString();
}
