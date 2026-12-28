import {
  In,
  LessThanOrEqual,
  type DataSource,
  type EntityManager,
} from 'typeorm';
import type { MailService } from '../mail/mail.service.js';

import {
  ContractorSchema,
  ContractorFlightSchema,
  ContractorRouteSchema,
  NotificationSchema,
} from '../../database/schemas/contractor.schema.js';
import { PostOfficeSchema } from '../../database/schemas/post-office.schema.js';
import {
  PostalItemSchema,
  type PostalItem,
} from '../../database/schemas/postal-item.schema.js';
import { PostalItemEventSchema } from '../../database/schemas/postal-item-event.schema.js';
import { AppError } from '../../lib/app-error.js';
import type { PostalItemQuote } from '../postal-items/postal-items.schemas.js';
import { scheduleDates } from './schedule-dates.js';

interface FlightCandidateRow {
  id: string;
  contractorId: string;
  departureAt: Date;
  arrivalAt: Date;
  distanceKm: number;
  pricePerKg: string;
  pricePer100Km: string;
  userId: string;
}

export class ContractorAssignmentService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly mailService: MailService,
  ) {}

  async checkForArrivals(): Promise<void> {
    const due = await this.dataSource
      .getRepository(ContractorFlightSchema)
      .existsBy({
        status: In(['scheduled', 'in_transit']),
        arrivalAt: LessThanOrEqual(new Date()),
      });
    if (due) await this.synchronize();
  }

  async synchronize(contractorId?: string): Promise<void> {
    const arrivals = await this.dataSource.transaction(async (manager) => {
      await this.reassignMissedPostalItems(manager, contractorId);
      return this.advanceDueFlights(manager, contractorId);
    });
    await this.sendArrivalEmails(arrivals);
  }

  async sendArrivalEmails(items: PostalItem[]): Promise<void> {
    const recipients = items.flatMap(
      ({ recipientEmail, destinationOfficeId, trackingNumber }) =>
        recipientEmail
          ? [{ to: recipientEmail, destinationOfficeId, trackingNumber }]
          : [],
    );
    if (!recipients.length) return;

    const officeIds = [
      ...new Set(recipients.map((item) => item.destinationOfficeId)),
    ];
    const offices = await this.dataSource
      .getRepository(PostOfficeSchema)
      .findBy({ id: In(officeIds) })
      .catch((error: unknown) => {
        console.error(
          'Failed to load pickup addresses for arrival emails',
          error,
        );
        return [];
      });
    const byId = new Map(offices.map((office) => [office.id, office]));
    for (const item of recipients) {
      const office = byId.get(item.destinationOfficeId);
      const location = office
        ? [office.postIndex, office.city, office.address]
            .filter(Boolean)
            .join(', ')
        : 'the destination post office';
      try {
        await this.mailService.send({
          to: item.to,
          subject: `Postal item ${item.trackingNumber} is ready for pickup`,
          text: `Your postal item ${item.trackingNumber} has arrived. You can pick it up at ${location}.`,
        });
      } catch (error) {
        console.error('Failed to send postal item arrival email', error);
      }
    }
  }

  async quote(
    manager: EntityManager,
    item: Pick<
      PostalItem,
      'originOfficeId' | 'destinationOfficeId' | 'weightGrams'
    >,
  ): Promise<PostalItemQuote> {
    const assignment = await this.findAssignment(manager, item);
    if (!assignment) {
      throw new AppError(
        422,
        "There's no suitable route",
        'NO_SUITABLE_CONTRACTOR_ROUTE',
      );
    }
    return assignment.quote;
  }

  private async findAssignment(
    manager: EntityManager,
    item: Pick<
      PostalItem,
      'originOfficeId' | 'destinationOfficeId' | 'weightGrams'
    >,
  ) {
    await ContractorAssignmentService.ensureUpcomingFlights(manager);
    const origin = await manager
      .getRepository(PostOfficeSchema)
      .findOneBy({ id: item.originOfficeId });
    const destination = await manager
      .getRepository(PostOfficeSchema)
      .findOneBy({ id: item.destinationOfficeId });
    if (!origin?.city || !destination?.city) {
      return null;
    }

    const warehouse = origin.isWarehouse
      ? origin
      : await manager
          .getRepository(PostOfficeSchema)
          .createQueryBuilder('office')
          .where('office.isWarehouse = true')
          .andWhere('LOWER(office.city) = LOWER(:originCity)', {
            originCity: origin.city,
          })
          .orderBy('office.postIndex', 'ASC')
          .getOne();
    if (!warehouse) {
      throw new AppError(
        422,
        'No warehouse is configured in the origin city',
        'NO_ORIGIN_WAREHOUSE',
      );
    }

    const routeRepository = manager.getRepository(ContractorRouteSchema);
    const exactRouteExists = await routeRepository
      .createQueryBuilder('route')
      .where('LOWER(BTRIM(route.originCity)) = LOWER(BTRIM(:originCity))', {
        originCity: origin.city,
      })
      .andWhere(
        'LOWER(BTRIM(route.destinationCity)) = LOWER(BTRIM(:destinationCity))',
        { destinationCity: destination.city },
      )
      .getExists();

    if (!exactRouteExists) {
      throw new AppError(
        422,
        "There's no suitable route",
        'NO_SUITABLE_CONTRACTOR_ROUTE',
      );
    }

    const candidate = await manager
      .getRepository(ContractorFlightSchema)
      .createQueryBuilder('flight')
      .setLock('pessimistic_write')
      .innerJoin(
        'contractors',
        'contractor',
        'contractor.id = flight.contractor_id',
      )
      .innerJoin(
        'contractor_routes',
        'route',
        `route.contractor_id = contractor.id
        AND LOWER(route.origin_city) = LOWER(:originCity)
        AND LOWER(route.destination_city) = LOWER(:destinationCity)`,
      )
      .select('flight.id', 'id')
      .addSelect('flight.contractor_id', 'contractorId')
      .addSelect('flight.departure_at', 'departureAt')
      .addSelect('flight.arrival_at', 'arrivalAt')
      .addSelect('flight.distance_km', 'distanceKm')
      .addSelect('contractor.price_per_kg', 'pricePerKg')
      .addSelect('contractor.price_per_100_km', 'pricePer100Km')
      .addSelect('contractor.user_id', 'userId')
      .where('flight.status = :status', { status: 'scheduled' })
      .andWhere('flight.departure_at > :now', { now: new Date() })
      .andWhere('LOWER(flight.origin_city) = LOWER(:originCity)', {
        originCity: origin.city,
      })
      .andWhere('LOWER(flight.destination_city) = LOWER(:destinationCity)', {
        destinationCity: destination.city,
      })
      .andWhere(
        `flight.max_weight_grams - COALESCE((
        SELECT SUM(assigned.weight_grams) FROM postal_items assigned
        WHERE assigned.contractor_flight_id = flight.id
          AND assigned.carrier_status IN ('accepted','in_transit')
      ), 0) >= :weight`,
        { weight: item.weightGrams },
      )
      .orderBy('flight.departure_at', 'ASC')
      .addOrderBy('flight.arrival_at', 'ASC')
      .setParameters({
        originCity: origin.city,
        destinationCity: destination.city,
      })
      .getRawOne<FlightCandidateRow>();

    if (!candidate) {
      throw new AppError(
        422,
        'No suitable carrier flight is available for this route',
        'NO_SUITABLE_CARRIER_FLIGHT',
      );
    }
    const reward = calculateReward(
      item.weightGrams,
      candidate.distanceKm,
      candidate.pricePerKg,
      candidate.pricePer100Km,
    );
    return {
      candidate,
      warehouse,
      quote: {
        flightId: candidate.id,
        estimatedDeliveryAt: new Date(candidate.arrivalAt).toISOString(),
        shippingCost: reward,
      },
    };
  }

  async assignNewPostalItem(
    manager: EntityManager,
    item: PostalItem,
    preserveClientCost = false,
    preserveCarrierAcceptance = false,
    confirmedQuote?: PostalItemQuote,
  ): Promise<PostalItem> {
    const assignment = await this.findAssignment(manager, item);
    if (
      confirmedQuote &&
      (!assignment ||
        assignment.quote.flightId !== confirmedQuote.flightId ||
        assignment.quote.estimatedDeliveryAt !==
          confirmedQuote.estimatedDeliveryAt ||
        assignment.quote.shippingCost !== confirmedQuote.shippingCost)
    ) {
      throw new AppError(
        409,
        'The shipping quote has changed. Request a new quote before creating the postal item.',
        'SHIPPING_QUOTE_CHANGED',
      );
    }
    if (!assignment) return item;
    const { candidate, warehouse, quote } = assignment;
    const reward = quote.shippingCost;
    if (item.contractorId && item.contractorId !== candidate.contractorId) {
      await this.notifyPreviousContractor(manager, item, candidate.id);
    }
    const update = {
      contractorId: candidate.contractorId,
      contractorFlightId: candidate.id,
      warehouseOfficeId: warehouse.id,
      carrierStatus:
        preserveCarrierAcceptance &&
        (item.carrierStatus === 'accepted' ||
          item.carrierStatus === 'in_transit')
          ? item.carrierStatus
          : ('awaiting_handover' as const),
      carrierReward: reward,
      clientShippingCost:
        preserveClientCost && item.clientShippingCost
          ? item.clientShippingCost
          : reward,
      estimatedDeliveryAt: new Date(candidate.arrivalAt),
      carrierAcceptedAt:
        preserveCarrierAcceptance && item.carrierStatus === 'accepted'
          ? item.carrierAcceptedAt
          : null,
      updatedAt: new Date(),
    };
    await manager
      .getRepository(PostalItemSchema)
      .update({ id: item.id }, update);
    await manager.getRepository(NotificationSchema).save({
      recipientUserId: candidate.userId,
      type: item.contractorFlightId
        ? 'postal_item_reassigned'
        : 'postal_item_assigned',
      title: item.contractorFlightId
        ? 'Postal item reassigned'
        : 'Postal item assigned',
      message: `Postal item ${item.trackingNumber} was assigned to flight`,
      payload: {
        postalItemId: item.id,
        flightId: candidate.id,
        trackingNumber: item.trackingNumber,
      },
      readAt: null,
    });
    if (item.contractorFlightId) {
      await manager.getRepository(NotificationSchema).save({
        recipientUserId: item.senderId,
        type: 'delivery_dates_changed',
        title: 'Delivery date changed',
        message: `Postal item ${item.trackingNumber} was moved to another flight`,
        payload: {
          postalItemId: item.id,
          flightId: candidate.id,
          trackingNumber: item.trackingNumber,
          changeKind: 'flight_reassigned',
          estimatedDeliveryAt: new Date(candidate.arrivalAt).toISOString(),
        },
        readAt: null,
      });
    }
    return { ...item, ...update };
  }

  async reassignExistingPostalItem(
    manager: EntityManager,
    item: PostalItem,
    preserveClientCost: boolean,
    preserveCarrierAcceptance: boolean,
  ): Promise<{ item: PostalItem; assigned: boolean }> {
    try {
      return {
        item: await this.assignNewPostalItem(
          manager,
          item,
          preserveClientCost,
          preserveCarrierAcceptance,
        ),
        assigned: true,
      };
    } catch (error) {
      if (!(error instanceof AppError) || !isAssignmentUnavailable(error)) {
        throw error;
      }
      const update = {
        contractorId: null,
        contractorFlightId: null,
        carrierStatus: null,
        carrierReward: null,
        clientShippingCost: preserveClientCost ? item.clientShippingCost : null,
        estimatedDeliveryAt: null,
        carrierAcceptedAt: null,
        updatedAt: new Date(),
      };
      if (item.contractorId) {
        await this.notifyPreviousContractor(manager, item, null);
      }
      await manager
        .getRepository(PostalItemSchema)
        .update({ id: item.id }, update);
      await manager.getRepository(NotificationSchema).save({
        recipientUserId: item.senderId,
        type: 'carrier_assignment_unavailable',
        title: 'Carrier assignment unavailable',
        message: `No replacement flight is currently available for ${item.trackingNumber}`,
        payload: {
          postalItemId: item.id,
          trackingNumber: item.trackingNumber,
        },
        readAt: null,
      });
      return { item: { ...item, ...update }, assigned: false };
    }
  }

  private async reassignMissedPostalItems(
    manager: EntityManager,
    contractorId?: string,
  ): Promise<void> {
    await ContractorAssignmentService.ensureUpcomingFlights(manager);
    const query = manager
      .getRepository(PostalItemSchema)
      .createQueryBuilder('item')
      .innerJoin(
        'contractor_flights',
        'flight',
        'flight.id = item.contractor_flight_id',
      )
      .where('item.carrierStatus = :status', {
        status: 'awaiting_handover',
      })
      .andWhere('flight.status = :flightStatus', {
        flightStatus: 'scheduled',
      })
      .andWhere('flight.departureAt <= :now', { now: new Date() });
    if (contractorId) {
      query.andWhere('item.contractorId = :contractorId', { contractorId });
    }
    const items = await query.getMany();
    for (const item of items) {
      await this.reassignExistingPostalItem(
        manager,
        item,
        item.currentStatusCode !== 'created',
        false,
      );
    }
  }

  static async ensureUpcomingFlights(
    manager: EntityManager,
    contractorId?: string,
  ): Promise<void> {
    const query = manager
      .getRepository('RegularFlightTemplate')
      .createQueryBuilder('template');
    if (contractorId) {
      query.where('template.contractorId = :contractorId', { contractorId });
    }
    const templates = (await query.getMany()) as Array<{
      id: string;
      contractorId: string;
      transportType: string;
      originCity: string;
      destinationCity: string;
      departureDay: number;
      departureTime: string;
      arrivalDay: number;
      arrivalTime: string;
      arrivalInCurrentMonth: boolean;
      distanceKm: number;
      maxWeightGrams: number;
    }>;
    const now = new Date();
    for (const template of templates) {
      for (let offset = 0; offset < 3; offset += 1) {
        const dates = scheduleDates(
          template,
          now.getUTCFullYear(),
          now.getUTCMonth() + offset,
        );
        if (!dates || dates.departureAt <= now) continue;
        await manager
          .createQueryBuilder()
          .insert()
          .into(ContractorFlightSchema)
          .values({
            contractorId: template.contractorId,
            templateId: template.id,
            flightNumber: `CF-${template.id.slice(0, 8).toUpperCase()}-${dates.departureAt.toISOString().slice(0, 10).replaceAll('-', '')}`,
            transportType: template.transportType,
            originCity: template.originCity,
            destinationCity: template.destinationCity,
            departureAt: dates.departureAt,
            arrivalAt: dates.arrivalAt,
            distanceKm: template.distanceKm,
            maxWeightGrams: template.maxWeightGrams,
            status: 'scheduled',
          })
          .orIgnore()
          .execute();
      }
    }
  }

  private async notifyPreviousContractor(
    manager: EntityManager,
    item: PostalItem,
    replacementFlightId: string | null,
  ): Promise<void> {
    const previous = await manager
      .getRepository(ContractorSchema)
      .createQueryBuilder('contractor')
      .select('contractor.userId', 'userId')
      .where('contractor.id = :contractorId', {
        contractorId: item.contractorId,
      })
      .getRawOne<{ userId: string }>();
    if (!previous) return;
    await manager.getRepository(NotificationSchema).save({
      recipientUserId: previous.userId,
      type: 'postal_item_removed_from_flight',
      title: 'Postal item removed from flight',
      message: `Postal item ${item.trackingNumber} is no longer assigned to its previous flight`,
      payload: {
        postalItemId: item.id,
        previousFlightId: item.contractorFlightId,
        replacementFlightId,
        trackingNumber: item.trackingNumber,
      },
      readAt: null,
    });
  }

  private async advanceDueFlights(
    manager: EntityManager,
    contractorId?: string,
  ): Promise<PostalItem[]> {
    const now = new Date();
    const departures = manager
      .getRepository(ContractorFlightSchema)
      .createQueryBuilder('flight')
      .setLock('pessimistic_write')
      .where('flight.status = :status', { status: 'scheduled' })
      .andWhere('flight.departureAt <= :now', { now });
    if (contractorId) {
      departures.andWhere('flight.contractorId = :contractorId', {
        contractorId,
      });
    }
    for (const flight of await departures.getMany()) {
      await manager
        .getRepository(ContractorFlightSchema)
        .update({ id: flight.id }, { status: 'in_transit', updatedAt: now });
      const acceptedItems = await manager
        .getRepository(PostalItemSchema)
        .findBy({
          contractorFlightId: flight.id,
          carrierStatus: 'accepted',
        });
      for (const item of acceptedItems) {
        await manager.getRepository(PostalItemSchema).update(
          { id: item.id },
          {
            carrierStatus: 'in_transit',
            currentStatusCode: 'in_transit',
            updatedAt: now,
          },
        );
        await manager.getRepository(PostalItemEventSchema).save({
          postalItemId: item.id,
          statusCode: 'in_transit',
          officeId: item.currentOfficeId,
          actorUserId: null,
          comment: `Carrier flight ${flight.flightNumber} departed automatically`,
        });
        await manager.getRepository(NotificationSchema).save({
          recipientUserId: item.senderId,
          type: 'postal_item_in_transit',
          title: 'Postal item is in transit',
          message: `Postal item ${item.trackingNumber} departed on flight ${flight.flightNumber}`,
          payload: {
            postalItemId: item.id,
            flightId: flight.id,
            trackingNumber: item.trackingNumber,
          },
          readAt: null,
        });
      }
    }

    const delivered: PostalItem[] = [];
    const arrivals = manager
      .getRepository(ContractorFlightSchema)
      .createQueryBuilder('flight')
      .setLock('pessimistic_write')
      .where('flight.status = :status', { status: 'in_transit' })
      .andWhere('flight.arrivalAt <= :now', { now });
    if (contractorId) {
      arrivals.andWhere('flight.contractorId = :contractorId', {
        contractorId,
      });
    }
    for (const flight of await arrivals.getMany()) {
      await manager
        .getRepository(ContractorFlightSchema)
        .update({ id: flight.id }, { status: 'completed', updatedAt: now });
      const transportedItems = await manager
        .getRepository(PostalItemSchema)
        .findBy({
          contractorFlightId: flight.id,
          carrierStatus: 'in_transit',
        });
      for (const item of transportedItems) {
        delivered.push(item);
        await manager.getRepository(PostalItemSchema).update(
          { id: item.id },
          {
            carrierStatus: 'delivered',
            currentStatusCode: 'delivered_to_office',
            currentOfficeId: item.destinationOfficeId,
            updatedAt: now,
          },
        );
        await manager.getRepository(PostalItemEventSchema).save({
          postalItemId: item.id,
          statusCode: 'delivered_to_office',
          officeId: item.destinationOfficeId,
          actorUserId: null,
          comment: `Carrier flight ${flight.flightNumber} arrived automatically`,
        });
        await manager.getRepository(NotificationSchema).save({
          recipientUserId: item.senderId,
          type: 'postal_item_delivered_by_carrier',
          title: 'Postal item arrived',
          message: `Postal item ${item.trackingNumber} arrived at its destination office`,
          payload: {
            postalItemId: item.id,
            flightId: flight.id,
            trackingNumber: item.trackingNumber,
          },
          readAt: null,
        });
      }
    }
    return delivered;
  }
}

function isAssignmentUnavailable(error: AppError): boolean {
  return (
    error.code === 'NO_SUITABLE_CONTRACTOR_ROUTE' ||
    error.code === 'NO_SUITABLE_CARRIER_FLIGHT'
  );
}

export function calculateReward(
  weightGrams: number,
  distanceKm: number,
  pricePerKg: string | number,
  pricePer100Km: string | number,
): string {
  const amount =
    (weightGrams / 1000) * Number(pricePerKg) +
    (distanceKm / 100) * Number(pricePer100Km);
  return amount.toFixed(2);
}
