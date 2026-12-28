import type { DataSource, SelectQueryBuilder } from 'typeorm';
import { PostOfficeSchema } from '../../database/schemas/post-office.schema.js';
import { PostalItemEventSchema } from '../../database/schemas/postal-item-event.schema.js';
import {
  PostalItemStatusSchema,
  type PostalItemStatusCode,
} from '../../database/schemas/postal-item-status.schema.js';
import {
  PostalItemSchema,
  type PostalItem,
  type PostalItemPaymentMethod,
} from '../../database/schemas/postal-item.schema.js';
import { AppError } from '../../lib/app-error.js';
import type { RequestUser } from '../auth/auth.types.js';
import {
  isOperatorRole,
  type OperatorRole,
} from '../../database/schemas/user.schema.js';
import type { MailService } from '../mail/mail.service.js';
import {
  canOperatorTransitionPostalItemStatus,
  getOperatorPostalItemTransitions,
} from '../postal-items/postal-item-status.js';
import type {
  OperatorPostalItemListQuery,
  UpdatePostalItemStatusInput,
} from './operator.schemas.js';
import {
  ContractorFlightSchema,
  ContractorSchema,
  NotificationSchema,
} from '../../database/schemas/contractor.schema.js';
import { ContractorAssignmentService } from '../contractors/assignment.service.js';

type ItemLocation = Pick<
  PostalItem,
  | 'currentStatusCode'
  | 'warehouseOfficeId'
  | 'originOfficeId'
  | 'destinationOfficeId'
  | 'currentOfficeId'
>;

interface OfficeAccess {
  role: OperatorRole;
  officeId: string;
}

const DESTINATION_VISIBLE_STATUSES: readonly PostalItemStatusCode[] = [
  'in_transit',
  'delivered_to_office',
  'issued',
  'returned',
];

const WAREHOUSE_VISIBLE_STATUSES: readonly PostalItemStatusCode[] = [
  'to_warehouse',
  'at_warehouse',
  'handed_to_contractor',
  'in_transit',
  'returned',
];

interface OperatorPostalItemRow {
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
  carrierAcceptedAt: Date | null;
  contractorOrganizationName: string | null;
  flightNumber: string | null;
  flightDepartureAt: Date | null;
  flightArrivalAt: Date | null;
}

interface OperatorHistoryRow {
  id: string;
  statusCode: PostalItemStatusCode;
  statusName: string;
  statusIsFinal: boolean;
  officeId: string | null;
  officePostIndex: string | null;
  officeAddress: string | null;
  actorUserId: string | null;
  actorName: string | null;
  comment: string | null;
  createdAt: Date;
}

interface StatusNotification {
  trackingNumber: string;
  statusName: string;
  comment: string | null;
  officePostIndex: string;
  recipients: string[];
}

export class OperatorService {
  private readonly assignments: ContractorAssignmentService;
  constructor(
    private readonly dataSource: DataSource,
    private readonly mailService: MailService,
  ) {
    this.assignments = new ContractorAssignmentService(dataSource, mailService);
  }

  async dashboard(operator: RequestUser) {
    await this.assignments.synchronize();
    const officeId = this.requireOffice(operator);
    const office = await this.dataSource
      .getRepository(PostOfficeSchema)
      .findOneBy({ id: officeId });
    if (!office) {
      throw new AppError(
        409,
        'The assigned post office no longer exists',
        'OPERATOR_OFFICE_NOT_FOUND',
      );
    }

    const visibleItems = this.applyOfficeVisibility(
      this.dataSource
        .getRepository(PostalItemSchema)
        .createQueryBuilder('item'),
      operator,
    );
    const openTasksQuery = this.dataSource
      .getRepository(PostalItemSchema)
      .createQueryBuilder('item');
    if (operator.role === 'warehouse_operator') {
      openTasksQuery.where('item.warehouseOfficeId = :officeId', { officeId });
      openTasksQuery.andWhere(
        'item.currentStatusCode IN (:...warehouseTaskStatuses)',
        { warehouseTaskStatuses: ['to_warehouse', 'at_warehouse'] },
      );
    } else {
      openTasksQuery.where(
        `(
          (item.currentStatusCode = 'created' AND item.originOfficeId = :officeId)
          OR (item.currentStatusCode = 'accepted' AND item.originOfficeId = :officeId)
          OR (
            item.currentStatusCode = 'delivered_to_office'
            AND item.destinationOfficeId = :officeId
          )
        )`,
        { officeId },
      );
    }
    const openTasks = await openTasksQuery.getCount();
    const incomingItems = await visibleItems
      .clone()
      .andWhere(
        operator.role === 'warehouse_operator'
          ? 'item.warehouseOfficeId = :officeId'
          : 'item.destinationOfficeId = :officeId',
        { officeId },
      )
      .andWhere('item.currentStatusCode = :status', {
        status:
          operator.role === 'warehouse_operator'
            ? 'to_warehouse'
            : 'in_transit',
      })
      .getCount();
    const readyItems = await visibleItems
      .clone()
      .andWhere(
        operator.role === 'warehouse_operator'
          ? 'item.warehouseOfficeId = :officeId'
          : 'item.destinationOfficeId = :officeId',
        { officeId },
      )
      .andWhere('item.currentStatusCode = :status', {
        status:
          operator.role === 'warehouse_operator'
            ? 'at_warehouse'
            : 'delivered_to_office',
      })
      .getCount();
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const processedToday = await this.dataSource
      .getRepository(PostalItemEventSchema)
      .createQueryBuilder('event')
      .where('event.actorUserId = :operatorId', { operatorId: operator.id })
      .andWhere('event.createdAt >= :startOfToday', { startOfToday })
      .andWhere('event.statusCode != :createdStatus', {
        createdStatus: 'created',
      })
      .getCount();

    return {
      operator: {
        id: operator.id,
        email: operator.email,
        fullName: operator.fullName,
        phone: operator.phone,
        role: operator.role,
      },
      office,
      summary: {
        openTasks,
        processedToday,
        incomingItems,
        readyItems,
      },
    };
  }

  async list(operator: RequestUser, filters: OperatorPostalItemListQuery) {
    await this.assignments.synchronize();
    const query = this.applyOfficeVisibility(this.createItemQuery(), operator);
    const officeId = operator.officeId;
    if (operator.role === 'admin' && filters.direction !== 'all') {
      throw new AppError(
        400,
        'Queue direction requires an assigned office',
        'INVALID_QUEUE_DIRECTION',
      );
    }

    if (filters.direction === 'current') {
      query.andWhere('item.currentOfficeId = :officeId', { officeId });
    } else if (filters.direction === 'incoming') {
      if (operator.role === 'warehouse_operator') {
        query
          .andWhere('item.warehouseOfficeId = :officeId', { officeId })
          .andWhere('item.currentStatusCode = :incomingStatus', {
            incomingStatus: 'to_warehouse',
          });
      } else {
        query
          .andWhere('item.destinationOfficeId = :officeId', { officeId })
          .andWhere(
            'item.currentStatusCode IN (:...destinationVisibleStatuses)',
            { destinationVisibleStatuses: DESTINATION_VISIBLE_STATUSES },
          );
      }
    } else if (filters.direction === 'outgoing') {
      if (operator.role === 'warehouse_operator') {
        query
          .andWhere('item.warehouseOfficeId = :officeId', { officeId })
          .andWhere('item.currentStatusCode IN (:...warehouseOutgoing)', {
            warehouseOutgoing: ['handed_to_contractor', 'in_transit'],
          });
      } else {
        query.andWhere('item.originOfficeId = :officeId', { officeId });
      }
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
    if (filters.participant) {
      query.andWhere(
        `(
          item.senderFullName ILIKE :participant
          OR item.senderEmail ILIKE :participant
          OR item.recipientFullName ILIKE :participant
          OR item.recipientEmail ILIKE :participant
        )`,
        { participant: `%${filters.participant}%` },
      );
    }

    const total = await query.clone().getCount();
    const rows = await query
      .orderBy('item.updatedAt', 'DESC')
      .addOrderBy('item.id', 'DESC')
      .offset((filters.page - 1) * filters.limit)
      .limit(filters.limit)
      .getRawMany<OperatorPostalItemRow>();

    return {
      items: rows.map((row) => this.toOperatorItem(row, operator)),
      pagination: {
        page: filters.page,
        limit: filters.limit,
        total,
        pages: total === 0 ? 0 : Math.ceil(total / filters.limit),
      },
    };
  }

  async get(operator: RequestUser, itemId: string) {
    await this.assignments.synchronize();
    const row = await this.applyOfficeVisibility(
      this.createItemQuery().where('item.id = :itemId', { itemId }),
      operator,
    ).getRawOne<OperatorPostalItemRow>();
    if (!row) {
      throw this.itemNotFound();
    }

    return {
      item: this.toOperatorItem(row, operator),
      history: await this.getHistory(itemId),
    };
  }

  async updateStatus(
    operator: RequestUser,
    itemId: string,
    input: UpdatePostalItemStatusInput,
  ) {
    const notification = await this.dataSource.transaction(async (manager) => {
      let item = await manager
        .getRepository(PostalItemSchema)
        .createQueryBuilder('item')
        .setLock('pessimistic_write')
        .where('item.id = :itemId', { itemId })
        .getOne();
      if (!item) throw this.itemNotFound();
      const access = this.itemAccess(operator, item);
      if (!access && operator.role === 'admin') {
        throw new AppError(
          409,
          'No office actions are available for this item',
          'INVALID_POSTAL_ITEM_STATUS_TRANSITION',
        );
      }
      if (
        !access ||
        (operator.role !== 'admin' && !this.isVisibleAtOffice(item, access))
      ) {
        throw this.itemNotFound();
      }
      if (
        !canOperatorTransitionPostalItemStatus(
          item.currentStatusCode,
          input.status,
          access.role,
        )
      ) {
        throw new AppError(
          409,
          `Invalid postal item status transition: ${item.currentStatusCode} -> ${input.status}`,
          'INVALID_POSTAL_ITEM_STATUS_TRANSITION',
        );
      }
      if (
        access.role === 'operator' &&
        item.currentStatusCode === 'accepted' &&
        input.status === 'to_warehouse' &&
        !this.hasCarrierAssignment(item)
      ) {
        item = await this.assignments.assignNewPostalItem(
          manager,
          item,
          true,
          false,
        );
        if (!this.hasCarrierAssignment(item)) {
          throw new AppError(
            422,
            'The origin and destination offices must have cities configured before this item can be sent to a warehouse',
            'POSTAL_ITEM_ROUTE_NOT_CONFIGURED',
          );
        }
      }
      const { officeId } = access;
      if (!this.canApplyAtOffice(item, access, input.status)) {
        throw new AppError(
          403,
          'This status transition must be performed at another post office',
          'POSTAL_ITEM_OFFICE_MISMATCH',
        );
      }

      const status = await manager
        .getRepository(PostalItemStatusSchema)
        .findOneBy({ code: input.status });
      if (!status) {
        throw new AppError(
          500,
          'Postal item status configuration is incomplete',
          'POSTAL_ITEM_STATUS_NOT_CONFIGURED',
        );
      }
      const office = await manager
        .getRepository(PostOfficeSchema)
        .findOneBy({ id: officeId });
      if (!office) {
        throw new AppError(
          409,
          'The assigned post office no longer exists',
          'OPERATOR_OFFICE_NOT_FOUND',
        );
      }

      const currentOfficeId =
        access.role === 'warehouse_operator' || input.status === 'issued'
          ? officeId
          : item.currentOfficeId;
      await manager.getRepository(PostalItemSchema).update(
        { id: item.id },
        {
          currentStatusCode: input.status,
          currentOfficeId,
          updatedAt: new Date(),
        },
      );
      await manager.getRepository(PostalItemEventSchema).save({
        postalItemId: item.id,
        statusCode: input.status,
        officeId,
        actorUserId: operator.id,
        comment: input.comment,
      });

      return {
        trackingNumber: item.trackingNumber,
        statusName: status.name,
        comment: input.comment,
        officePostIndex: office.postIndex,
        recipients: uniqueDeliverableEmails([
          item.senderEmail,
          item.recipientEmail,
        ]),
      } satisfies StatusNotification;
    });

    await this.sendStatusNotifications(notification);
    return this.get(operator, itemId);
  }

  async handoffToCarrier(operator: RequestUser, itemId: string) {
    if (operator.role !== 'warehouse_operator' && operator.role !== 'admin') {
      throw new AppError(
        403,
        'Only a warehouse operator or administrator can hand an item to a contractor',
        'WAREHOUSE_OPERATOR_REQUIRED',
      );
    }
    const action = await this.dataSource.transaction(async (manager) => {
      const item = await manager
        .getRepository(PostalItemSchema)
        .createQueryBuilder('item')
        .setLock('pessimistic_write')
        .where('item.id = :itemId', { itemId })
        .getOne();
      if (!item) throw this.itemNotFound();
      const officeId =
        operator.role === 'admin'
          ? item.warehouseOfficeId
          : this.requireOffice(operator);
      if (!officeId || item.warehouseOfficeId !== officeId)
        throw this.itemNotFound();
      if (item.currentStatusCode !== 'at_warehouse') {
        throw new AppError(
          409,
          'Only a postal item accepted at the warehouse can be handed to a contractor',
          'POSTAL_ITEM_NOT_READY_FOR_CARRIER',
        );
      }
      if (
        !item.contractorId ||
        !item.contractorFlightId ||
        item.carrierStatus !== 'awaiting_handover'
      ) {
        throw new AppError(
          409,
          'The postal item has no pending carrier assignment',
          'CARRIER_ASSIGNMENT_NOT_PENDING',
        );
      }
      const flight = await manager
        .getRepository(ContractorFlightSchema)
        .createQueryBuilder('flight')
        .setLock('pessimistic_write')
        .where('flight.id = :flightId', { flightId: item.contractorFlightId })
        .getOne();
      if (
        !flight ||
        flight.status !== 'scheduled' ||
        flight.departureAt.getTime() <= Date.now()
      ) {
        const replacement = await this.assignments.reassignExistingPostalItem(
          manager,
          item,
          true,
          false,
        );
        return replacement.assigned ? 'reassigned' : 'unassigned';
      }
      const occupiedRow = await manager
        .getRepository(PostalItemSchema)
        .createQueryBuilder('assigned')
        .select('COALESCE(SUM(assigned.weightGrams),0)', 'weight')
        .where('assigned.contractorFlightId = :flightId', {
          flightId: flight.id,
        })
        .andWhere('assigned.carrierStatus IN (:...statuses)', {
          statuses: ['accepted', 'in_transit'],
        })
        .getRawOne<{ weight: string }>();
      if (
        Number(occupiedRow?.weight ?? 0) + item.weightGrams >
        flight.maxWeightGrams
      ) {
        const replacement = await this.assignments.reassignExistingPostalItem(
          manager,
          item,
          true,
          false,
        );
        return replacement.assigned ? 'reassigned' : 'unassigned';
      }
      await manager.getRepository(PostalItemSchema).update(
        { id: item.id },
        {
          carrierStatus: 'accepted',
          currentStatusCode: 'handed_to_contractor',
          carrierAcceptedAt: new Date(),
          updatedAt: new Date(),
        },
      );
      await manager.getRepository(PostalItemEventSchema).save({
        postalItemId: item.id,
        statusCode: 'handed_to_contractor',
        officeId,
        actorUserId: operator.id,
        comment: `Handed to contractor for flight ${flight.flightNumber}`,
      });
      const contractor = await manager
        .getRepository(ContractorSchema)
        .findOneByOrFail({ id: item.contractorId });
      await manager.getRepository(NotificationSchema).save({
        recipientUserId: contractor.userId,
        type: 'postal_item_accepted_by_carrier',
        title: 'Postal item handed over',
        message: `Postal item ${item.trackingNumber} was handed over for flight ${flight.flightNumber}`,
        payload: {
          postalItemId: item.id,
          flightId: flight.id,
          trackingNumber: item.trackingNumber,
          flightNumber: flight.flightNumber,
        },
        readAt: null,
      });
      return 'handed_off';
    });
    return { ...(await this.get(operator, itemId)), action };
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
      .addSelect('item.carrierAcceptedAt', 'carrierAcceptedAt')
      .addSelect('carrier.organization_name', 'contractorOrganizationName')
      .addSelect('carrierFlight.flight_number', 'flightNumber')
      .addSelect('carrierFlight.departure_at', 'flightDepartureAt')
      .addSelect('carrierFlight.arrival_at', 'flightArrivalAt');
  }

  private itemAccess(
    actor: RequestUser,
    item: ItemLocation,
  ): OfficeAccess | null {
    if (isOperatorRole(actor.role)) {
      return { role: actor.role, officeId: this.requireOffice(actor) };
    }
    if (actor.role !== 'admin') return null;

    // Admin actions use the office responsible for this stage. The event keeps the actual actor.
    switch (item.currentStatusCode) {
      case 'created':
      case 'accepted':
        return { role: 'operator', officeId: item.originOfficeId };
      case 'to_warehouse':
      case 'at_warehouse':
        return item.warehouseOfficeId
          ? { role: 'warehouse_operator', officeId: item.warehouseOfficeId }
          : null;
      case 'delivered_to_office':
        return { role: 'operator', officeId: item.destinationOfficeId };
      default:
        return null;
    }
  }

  private applyOfficeVisibility<T extends SelectQueryBuilder<PostalItem>>(
    query: T,
    operator: RequestUser,
  ): T {
    if (operator.role === 'admin') return query;
    const officeId = this.requireOffice(operator);
    if (operator.role === 'warehouse_operator') {
      return query.andWhere(
        `(
          item.warehouseOfficeId = :officeId
          AND item.currentStatusCode IN (:...warehouseVisibleStatuses)
        )`,
        {
          officeId,
          warehouseVisibleStatuses: WAREHOUSE_VISIBLE_STATUSES,
        },
      );
    }
    return query.andWhere(
      `(
        item.originOfficeId = :officeId
        OR (
          item.destinationOfficeId = :officeId
          AND item.currentStatusCode IN (:...destinationVisibleStatuses)
        )
      )`,
      { officeId, destinationVisibleStatuses: DESTINATION_VISIBLE_STATUSES },
    );
  }

  private isVisibleAtOffice(item: PostalItem, operator: OfficeAccess): boolean {
    const { officeId } = operator;
    if (operator.role === 'warehouse_operator') {
      return (
        item.warehouseOfficeId === officeId &&
        WAREHOUSE_VISIBLE_STATUSES.includes(item.currentStatusCode)
      );
    }
    return (
      item.originOfficeId === officeId ||
      (item.destinationOfficeId === officeId &&
        DESTINATION_VISIBLE_STATUSES.includes(item.currentStatusCode))
    );
  }

  private canApplyAtOffice(
    item: ItemLocation,
    operator: OfficeAccess,
    nextStatus: PostalItemStatusCode,
  ): boolean {
    const { officeId } = operator;
    if (operator.role === 'warehouse_operator') {
      if (item.warehouseOfficeId !== officeId) return false;
      if (item.currentStatusCode === 'to_warehouse') {
        return nextStatus === 'at_warehouse' || nextStatus === 'returned';
      }
      if (item.currentStatusCode === 'at_warehouse') {
        return nextStatus === 'returned';
      }
      return false;
    }
    if (item.currentStatusCode === 'created') {
      return item.originOfficeId === officeId;
    }
    if (item.currentStatusCode === 'accepted') {
      if (item.originOfficeId !== officeId) return false;
      if (nextStatus === 'to_warehouse') {
        return true;
      }
      return nextStatus === 'returned';
    }
    if (item.currentStatusCode === 'delivered_to_office') {
      return (
        item.destinationOfficeId === officeId &&
        item.currentOfficeId === officeId
      );
    }
    return false;
  }

  private hasCarrierAssignment(item: PostalItem): boolean {
    return Boolean(
      item.warehouseOfficeId &&
      item.contractorId &&
      item.contractorFlightId &&
      item.carrierStatus === 'awaiting_handover',
    );
  }

  private async getHistory(itemId: string) {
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
      .addSelect('eventOffice.post_index', 'officePostIndex')
      .addSelect('eventOffice.address', 'officeAddress')
      .addSelect('event.actorUserId', 'actorUserId')
      .addSelect('actor.full_name', 'actorName')
      .addSelect('event.comment', 'comment')
      .addSelect('event.createdAt', 'createdAt')
      .where('event.postalItemId = :itemId', { itemId })
      .orderBy('event.createdAt', 'ASC')
      .addOrderBy('event.id', 'ASC')
      .getRawMany<OperatorHistoryRow>();

    return rows.map((row) => ({
      id: row.id,
      status: {
        code: row.statusCode,
        name: row.statusName,
        isFinal: row.statusIsFinal,
      },
      office: row.officeId
        ? {
            id: row.officeId,
            postIndex: row.officePostIndex,
            address: row.officeAddress,
          }
        : null,
      actor: row.actorUserId
        ? { id: row.actorUserId, fullName: row.actorName }
        : null,
      comment: row.comment,
      createdAt: toIsoString(row.createdAt),
    }));
  }

  private toOperatorItem(row: OperatorPostalItemRow, operator: RequestUser) {
    const access = this.itemAccess(operator, row);
    return {
      id: row.id,
      trackingNumber: row.trackingNumber,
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
      allowedTransitions: access
        ? getOperatorPostalItemTransitions(
            row.currentStatusCode,
            access.role,
          ).filter((status) => this.canApplyAtOffice(row, access, status))
        : [],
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
            acceptedAt: row.carrierAcceptedAt
              ? toIsoString(row.carrierAcceptedAt)
              : null,
          }
        : null,
      canHandoffToCarrier:
        access?.role === 'warehouse_operator' &&
        row.currentStatusCode === 'at_warehouse' &&
        row.warehouseOfficeId === access.officeId &&
        row.carrierStatus === 'awaiting_handover',
      createdAt: toIsoString(row.createdAt),
      updatedAt: toIsoString(row.updatedAt),
    };
  }

  private async sendStatusNotifications(
    notification: StatusNotification,
  ): Promise<void> {
    const commentLine = notification.comment
      ? `\nComment: ${notification.comment}`
      : '';
    const htmlComment = notification.comment
      ? `<p>Comment: ${escapeHtml(notification.comment)}</p>`
      : '';
    const results = await Promise.allSettled(
      notification.recipients.map((recipient) =>
        this.mailService.send({
          to: recipient,
          subject: `Postal item ${notification.trackingNumber} status update`,
          text: `Postal item ${notification.trackingNumber} is now ${notification.statusName}.\nPost office: ${notification.officePostIndex}${commentLine}`,
          html: `<p>Postal item <strong>${notification.trackingNumber}</strong> is now <strong>${escapeHtml(notification.statusName)}</strong>.</p><p>Post office: ${escapeHtml(notification.officePostIndex)}</p>${htmlComment}`,
        }),
      ),
    );
    for (const result of results) {
      if (result.status === 'rejected') {
        console.error('Failed to send postal item status email', result.reason);
      }
    }
  }

  private requireOffice(operator: RequestUser): string {
    if (!operator.officeId) {
      throw new AppError(
        403,
        'An assigned post office is required for operator access',
        'OPERATOR_OFFICE_REQUIRED',
      );
    }
    return operator.officeId;
  }

  private itemNotFound() {
    return new AppError(404, 'Postal item not found', 'POSTAL_ITEM_NOT_FOUND');
  }
}

function uniqueDeliverableEmails(values: Array<string | null>): string[] {
  const emails = new Map<string, string>();
  for (const value of values) {
    const email = value?.trim();
    if (email?.includes('@')) {
      emails.set(email.toLowerCase(), email);
    }
  }
  return [...emails.values()];
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function toIsoString(value: Date): string {
  return new Date(value).toISOString();
}
