import {
  IsNull,
  QueryFailedError,
  type DataSource,
  type EntityManager,
} from 'typeorm';
import {
  ContractorApplicationSchema,
  ContractorFlightSchema,
  ContractorRouteSchema,
  ContractorSchema,
  ContractorTariffHistorySchema,
  NotificationSchema,
  RegularFlightTemplateSchema,
  TariffChangeRequestSchema,
  type Contractor,
  type ContractorApplication,
  type ContractorFlight,
  type ScheduleRow,
} from '../../database/schemas/contractor.schema.js';
import { PostalItemEventSchema } from '../../database/schemas/postal-item-event.schema.js';
import { PostOfficeSchema } from '../../database/schemas/post-office.schema.js';
import {
  PostalItemSchema,
  type CarrierStatus,
} from '../../database/schemas/postal-item.schema.js';
import { UserSchema } from '../../database/schemas/user.schema.js';
import { AppError } from '../../lib/app-error.js';
import { hashPassword } from '../../lib/password.js';
import type { MailService } from '../mail/mail.service.js';
import {
  calculateReward,
  ContractorAssignmentService,
} from './assignment.service.js';
import type {
  ApplicationDecisionInput,
  ApplicationListQuery,
  ContractorFlightListQuery,
  ContractorParcelListQuery,
  CreateContractorApplicationInput,
  TariffChangeInput,
  TariffDecisionInput,
  TariffRequestListQuery,
  UpdateFlightInput,
} from './contractor.schemas.js';
import { scheduleDates } from './schedule-dates.js';
import { parseScheduleWorkbook } from './schedule-xlsx.js';

interface UploadedSchedule {
  originalname: string;
  buffer: Buffer;
}

export class ContractorsService {
  private readonly assignments = new ContractorAssignmentService();

  constructor(
    private readonly dataSource: DataSource,
    private readonly mailService: MailService,
  ) {}

  async submitApplication(
    input: CreateContractorApplicationInput,
    file?: UploadedSchedule,
  ) {
    if (!file) {
      throw new AppError(
        422,
        'An .xlsx schedule file is required',
        'SCHEDULE_FILE_REQUIRED',
      );
    }
    const scheduleRows = await parseScheduleWorkbook(file.buffer);
    const scheduleRoutes = uniqueRoutes(
      scheduleRows.map(({ originCity, destinationCity }) => ({
        originCity,
        destinationCity,
      })),
    );
    const routes = uniqueRoutes(input.routes);
    const declared = new Set(
      routes.map((route) => routeKey(route.originCity, route.destinationCity)),
    );
    const scheduled = new Set(
      scheduleRoutes.map((route) =>
        routeKey(route.originCity, route.destinationCity),
      ),
    );
    if (
      [...declared].some((route) => !scheduled.has(route)) ||
      [...scheduled].some((route) => !declared.has(route))
    ) {
      throw new AppError(
        422,
        'Declared routes must match the routes in the schedule',
        'SCHEDULE_ROUTES_MISMATCH',
        { declared: routes, scheduled: scheduleRoutes },
      );
    }
    await this.assertRouteCitiesHaveOffices(routes);
    const passwordHash = await hashPassword(input.password);
    try {
      const application = await this.dataSource.transaction(async (manager) => {
        if (
          await manager
            .getRepository(UserSchema)
            .existsBy({ email: input.email })
        ) {
          throw new AppError(
            409,
            'An account with this email already exists',
            'EMAIL_ALREADY_REGISTERED',
          );
        }
        const saved = await manager
          .getRepository(ContractorApplicationSchema)
          .save({
            organizationName: input.organizationName,
            registrationNumber: input.registrationNumber,
            contactPerson: input.contactPerson,
            email: input.email,
            phone: input.phone,
            passwordHash,
            pricePerKg: input.pricePerKg.toFixed(2),
            pricePer100Km: input.pricePer100Km.toFixed(2),
            routes,
            scheduleRows,
            scheduleFileName: file.originalname,
            scheduleFile: file.buffer,
            status: 'pending',
            reviewComment: null,
            reviewedBy: null,
            reviewedAt: null,
          });
        const admins = await manager
          .getRepository(UserSchema)
          .findBy({ role: 'admin' });
        if (admins.length > 0) {
          await manager.getRepository(NotificationSchema).save(
            admins.map((admin) => ({
              recipientUserId: admin.id,
              type: 'contractor_application_submitted',
              title: 'New contractor application',
              message: `${saved.organizationName} submitted an application`,
              payload: {
                applicationId: saved.id,
                organizationName: saved.organizationName,
              },
              readAt: null,
            })),
          );
        }
        return saved;
      });
      return { application: this.toApplication(application) };
    } catch (error: unknown) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === '23505'
      ) {
        throw new AppError(
          409,
          'A pending application with these details already exists',
          'CONTRACTOR_APPLICATION_ALREADY_EXISTS',
        );
      }
      throw error;
    }
  }

  async listApplications(filters: ApplicationListQuery) {
    const query = this.dataSource
      .getRepository(ContractorApplicationSchema)
      .createQueryBuilder('application');
    if (filters.status)
      query.andWhere('application.status = :status', {
        status: filters.status,
      });
    if (filters.search) {
      query.andWhere(
        `(application.organizationName ILIKE :search OR application.registrationNumber ILIKE :search OR application.email ILIKE :search)`,
        { search: `%${filters.search}%` },
      );
    }
    const total = await query.clone().getCount();
    const applications = await query
      .orderBy('application.createdAt', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getMany();
    return paginated(
      applications.map((item) => this.toApplication(item)),
      filters,
      total,
      'applications',
    );
  }

  async getApplication(id: string) {
    const application = await this.dataSource
      .getRepository(ContractorApplicationSchema)
      .findOneBy({ id });
    if (!application)
      throw new AppError(
        404,
        'Contractor application not found',
        'CONTRACTOR_APPLICATION_NOT_FOUND',
      );
    return { application: this.toApplication(application) };
  }

  async getApplicationSchedule(id: string) {
    const application = await this.dataSource
      .getRepository(ContractorApplicationSchema)
      .createQueryBuilder('application')
      .addSelect('application.scheduleFile')
      .where('application.id = :id', { id })
      .getOne();
    if (!application)
      throw new AppError(
        404,
        'Contractor application not found',
        'CONTRACTOR_APPLICATION_NOT_FOUND',
      );
    return {
      filename: application.scheduleFileName,
      buffer: application.scheduleFile,
    };
  }

  async decideApplication(
    adminId: string,
    id: string,
    input: ApplicationDecisionInput,
  ) {
    let email: { to: string; subject: string; text: string } | null = null;
    const result = await this.dataSource.transaction(async (manager) => {
      const application = await manager
        .getRepository(ContractorApplicationSchema)
        .createQueryBuilder('application')
        .addSelect('application.passwordHash')
        .setLock('pessimistic_write')
        .where('application.id = :id', { id })
        .getOne();
      if (!application)
        throw new AppError(
          404,
          'Contractor application not found',
          'CONTRACTOR_APPLICATION_NOT_FOUND',
        );
      if (application.status !== 'pending') {
        throw new AppError(
          409,
          'The application has already been reviewed',
          'CONTRACTOR_APPLICATION_ALREADY_REVIEWED',
        );
      }
      const now = new Date();
      if (input.decision === 'reject') {
        await manager.getRepository(ContractorApplicationSchema).update(
          { id },
          {
            status: 'rejected',
            reviewComment: input.comment ?? null,
            reviewedBy: adminId,
            reviewedAt: now,
          },
        );
        email = {
          to: application.email,
          subject: 'Contractor application rejected',
          text: `Your contractor application was rejected. ${input.comment ?? ''}`,
        };
        return { applicationId: id, status: 'rejected' as const };
      }
      if (
        await manager
          .getRepository(UserSchema)
          .existsBy({ email: application.email })
      ) {
        throw new AppError(
          409,
          'An account with the application email already exists',
          'EMAIL_ALREADY_REGISTERED',
        );
      }
      const user = await manager.getRepository(UserSchema).save({
        email: application.email,
        passwordHash: application.passwordHash,
        emailVerifiedAt: now,
        role: 'contractor',
        fullName: application.contactPerson,
        address: null,
        phone: application.phone,
        officeId: null,
      });
      const contractor = await manager.getRepository(ContractorSchema).save({
        userId: user.id,
        applicationId: application.id,
        organizationName: application.organizationName,
        registrationNumber: application.registrationNumber,
        contactPerson: application.contactPerson,
        phone: application.phone,
        pricePerKg: application.pricePerKg,
        pricePer100Km: application.pricePer100Km,
      });
      await manager.getRepository(ContractorRouteSchema).save(
        application.routes.map((route) => ({
          contractorId: contractor.id,
          ...route,
        })),
      );
      const templates = await manager
        .getRepository(RegularFlightTemplateSchema)
        .save(
          application.scheduleRows.map((row) => ({
            contractorId: contractor.id,
            ...row,
          })),
        );
      await this.generateFlights(manager, contractor.id, templates, now);
      await manager.getRepository(ContractorTariffHistorySchema).save({
        contractorId: contractor.id,
        pricePerKg: contractor.pricePerKg,
        pricePer100Km: contractor.pricePer100Km,
        effectiveFrom: now,
        effectiveTo: null,
        approvedBy: adminId,
      });
      await manager.getRepository(ContractorApplicationSchema).update(
        { id },
        {
          status: 'approved',
          reviewComment: input.comment ?? null,
          reviewedBy: adminId,
          reviewedAt: now,
        },
      );
      await manager.getRepository(NotificationSchema).save({
        recipientUserId: user.id,
        type: 'contractor_application_approved',
        title: 'Application approved',
        message: 'Your contractor account is ready',
        payload: { applicationId: id, contractorId: contractor.id },
        readAt: null,
      });
      email = {
        to: application.email,
        subject: 'Contractor application approved',
        text: 'Your contractor account has been approved. You can now sign in.',
      };
      return {
        applicationId: id,
        contractorId: contractor.id,
        userId: user.id,
        status: 'approved' as const,
      };
    });
    if (email) await this.sendMailSafely(email);
    return result;
  }

  async profile(userId: string) {
    const contractor = await this.requireContractor(userId);
    const [user, routes, pendingTariffRequest] = await Promise.all([
      this.dataSource.getRepository(UserSchema).findOneByOrFail({ id: userId }),
      this.dataSource.getRepository(ContractorRouteSchema).find({
        where: { contractorId: contractor.id },
        order: { originCity: 'ASC', destinationCity: 'ASC' },
      }),
      this.dataSource.getRepository(TariffChangeRequestSchema).findOne({
        where: { contractorId: contractor.id, status: 'pending' },
        order: { createdAt: 'DESC' },
      }),
    ]);
    return {
      contractor: {
        ...contractor,
        email: user.email,
        routes,
        pendingTariffRequest,
      },
    };
  }

  async listParcels(userId: string, filters: ContractorParcelListQuery) {
    const contractor = await this.requireContractor(userId);
    await this.dataSource.transaction((manager) =>
      this.assignments.reassignMissedPostalItems(manager, contractor.id),
    );
    const query = this.dataSource
      .getRepository(PostalItemSchema)
      .createQueryBuilder('item')
      .leftJoin(
        'contractor_flights',
        'flight',
        'flight.id = item.contractor_flight_id',
      )
      .innerJoin('post_offices', 'origin', 'origin.id = item.origin_office_id')
      .innerJoin(
        'post_offices',
        'destination',
        'destination.id = item.destination_office_id',
      )
      .select('item.id', 'id')
      .addSelect('item.tracking_number', 'trackingNumber')
      .addSelect('item.weight_grams', 'weightGrams')
      .addSelect('item.current_status_code', 'postalStatus')
      .addSelect('item.carrier_status', 'carrierStatus')
      .addSelect('item.carrier_reward', 'reward')
      .addSelect('item.estimated_delivery_at', 'estimatedDeliveryAt')
      .addSelect('item.carrier_accepted_at', 'carrierAcceptedAt')
      .addSelect('origin.city', 'originCity')
      .addSelect('destination.city', 'destinationCity')
      .addSelect('flight.id', 'flightId')
      .addSelect('flight.flight_number', 'flightNumber')
      .addSelect('flight.departure_at', 'departureAt')
      .addSelect('flight.arrival_at', 'arrivalAt')
      .where('item.contractor_id = :contractorId', {
        contractorId: contractor.id,
      });
    if (filters.status)
      query.andWhere('item.carrier_status = :status', {
        status: filters.status,
      });
    if (filters.flightId)
      query.andWhere('item.contractor_flight_id = :flightId', {
        flightId: filters.flightId,
      });
    const total = await query.clone().getCount();
    const items = await query
      .orderBy('item.updated_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getRawMany();
    const flightOptions = await this.dataSource
      .getRepository(ContractorFlightSchema)
      .createQueryBuilder('flight')
      .innerJoin(
        'postal_items',
        'item',
        'item.contractor_flight_id = flight.id',
      )
      .select('flight.id', 'id')
      .addSelect('flight.flight_number', 'flightNumber')
      .addSelect('flight.origin_city', 'originCity')
      .addSelect('flight.destination_city', 'destinationCity')
      .addSelect('flight.departure_at', 'departureAt')
      .where('flight.contractor_id = :contractorId', {
        contractorId: contractor.id,
      })
      .distinct(true)
      .orderBy('flight.departure_at', 'DESC')
      .getRawMany();
    return {
      ...paginated(items.map(normalizeRawDates), filters, total, 'items'),
      flightOptions: flightOptions.map(normalizeRawDates),
    };
  }

  async listFlights(userId: string, filters: ContractorFlightListQuery) {
    const contractor = await this.requireContractor(userId);
    await this.dataSource.transaction((manager) =>
      this.assignments.ensureUpcomingFlights(manager, contractor.id),
    );
    await this.dataSource.transaction((manager) =>
      this.assignments.reassignMissedPostalItems(manager, contractor.id),
    );
    const now = new Date();
    const end = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 1),
    );
    const query = this.dataSource
      .getRepository(ContractorFlightSchema)
      .createQueryBuilder('flight')
      .select('flight.id', 'id')
      .addSelect('flight.flight_number', 'flightNumber')
      .addSelect('flight.transport_type', 'transportType')
      .addSelect('flight.origin_city', 'originCity')
      .addSelect('flight.destination_city', 'destinationCity')
      .addSelect('flight.departure_at', 'departureAt')
      .addSelect('flight.arrival_at', 'arrivalAt')
      .addSelect('flight.distance_km', 'distanceKm')
      .addSelect('flight.max_weight_grams', 'maxWeightGrams')
      .addSelect('flight.status', 'status')
      .addSelect(
        `COALESCE(SUM(CASE WHEN item.carrier_status IN ('accepted','in_transit') THEN item.weight_grams ELSE 0 END),0)`,
        'occupiedWeightGrams',
      )
      .addSelect('COUNT(item.id)', 'parcelCount')
      .leftJoin('postal_items', 'item', 'item.contractor_flight_id = flight.id')
      .where('flight.contractor_id = :contractorId', {
        contractorId: contractor.id,
      })
      .andWhere(
        '(flight.departure_at >= :monthStart OR flight.arrival_at >= :monthStart)',
        {
          monthStart: new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
          ),
        },
      )
      .andWhere('flight.departure_at < :end', { end });
    if (filters.status)
      query.andWhere('flight.status = :status', { status: filters.status });
    query.groupBy('flight.id');
    const total = await query.clone().getCount();
    const rows = await query
      .orderBy('flight.departure_at', 'ASC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getRawMany();
    const flights = rows.map((row) => {
      const occupied = Number(row.occupiedWeightGrams);
      return {
        ...normalizeRawDates(row),
        distanceKm: Number(row.distanceKm),
        maxWeightGrams: Number(row.maxWeightGrams),
        occupiedWeightGrams: occupied,
        freeWeightGrams: Number(row.maxWeightGrams) - occupied,
        parcelCount: Number(row.parcelCount),
        arrivalMonth: new Date(row.arrivalAt as string | Date)
          .toISOString()
          .slice(0, 7),
      };
    });
    return paginated(flights, filters, total, 'flights');
  }

  async requestTariffChange(userId: string, input: TariffChangeInput) {
    const contractor = await this.requireContractor(userId);
    try {
      const request = await this.dataSource.transaction(async (manager) => {
        const saved = await manager
          .getRepository(TariffChangeRequestSchema)
          .save({
            contractorId: contractor.id,
            proposedPricePerKg: input.pricePerKg.toFixed(2),
            proposedPricePer100Km: input.pricePer100Km.toFixed(2),
            status: 'pending',
            reviewComment: null,
            reviewedBy: null,
            reviewedAt: null,
          });
        await this.notifyAdmins(
          manager,
          'tariff_change_requested',
          'Tariff change requested',
          `${contractor.organizationName} proposed new tariffs`,
          {
            tariffRequestId: saved.id,
            organizationName: contractor.organizationName,
          },
        );
        return saved;
      });
      return { request };
    } catch (error: unknown) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === '23505'
      ) {
        throw new AppError(
          409,
          'A tariff change is already pending',
          'TARIFF_CHANGE_ALREADY_PENDING',
        );
      }
      throw error;
    }
  }

  async listTariffRequests(filters: TariffRequestListQuery) {
    const query = this.dataSource
      .getRepository(TariffChangeRequestSchema)
      .createQueryBuilder('request')
      .innerJoinAndMapOne(
        'request.contractor',
        'contractors',
        'contractor',
        'contractor.id = request.contractor_id',
      );
    if (filters.status)
      query.andWhere('request.status = :status', { status: filters.status });
    const total = await query.clone().getCount();
    const requests = await query
      .orderBy('request.createdAt', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getMany();
    return paginated(requests, filters, total, 'requests');
  }

  async decideTariffRequest(
    adminId: string,
    id: string,
    input: TariffDecisionInput,
  ) {
    let email: { to: string; subject: string; text: string } | null = null;
    const result = await this.dataSource.transaction(async (manager) => {
      const request = await manager
        .getRepository(TariffChangeRequestSchema)
        .createQueryBuilder('request')
        .setLock('pessimistic_write')
        .where('request.id = :id', { id })
        .getOne();
      if (!request)
        throw new AppError(
          404,
          'Tariff change request not found',
          'TARIFF_REQUEST_NOT_FOUND',
        );
      if (request.status !== 'pending')
        throw new AppError(
          409,
          'The tariff request has already been reviewed',
          'TARIFF_REQUEST_ALREADY_REVIEWED',
        );
      const contractor = await manager
        .getRepository(ContractorSchema)
        .findOneByOrFail({ id: request.contractorId });
      const now = new Date();
      const status = input.decision === 'approve' ? 'approved' : 'rejected';
      await manager.getRepository(TariffChangeRequestSchema).update(
        { id },
        {
          status,
          reviewComment: input.comment ?? null,
          reviewedBy: adminId,
          reviewedAt: now,
        },
      );
      if (status === 'approved') {
        await manager
          .getRepository(ContractorTariffHistorySchema)
          .update(
            { contractorId: contractor.id, effectiveTo: IsNull() },
            { effectiveTo: now },
          );
        await manager.getRepository(ContractorSchema).update(
          { id: contractor.id },
          {
            pricePerKg: request.proposedPricePerKg,
            pricePer100Km: request.proposedPricePer100Km,
          },
        );
        await manager.getRepository(ContractorTariffHistorySchema).save({
          contractorId: contractor.id,
          pricePerKg: request.proposedPricePerKg,
          pricePer100Km: request.proposedPricePer100Km,
          effectiveFrom: now,
          effectiveTo: null,
          approvedBy: adminId,
        });
      }
      await manager.getRepository(NotificationSchema).save({
        recipientUserId: contractor.userId,
        type: `tariff_change_${status}`,
        title: `Tariff change ${status}`,
        message: input.comment ?? `Your tariff change was ${status}`,
        payload: {
          tariffRequestId: id,
          reviewComment: input.comment ?? null,
        },
        readAt: null,
      });
      const contractorUser = await manager
        .getRepository(UserSchema)
        .findOneByOrFail({ id: contractor.userId });
      email = {
        to: contractorUser.email,
        subject: `Tariff change ${status}`,
        text: input.comment ?? `Your tariff change request was ${status}.`,
      };
      return { requestId: id, status };
    });
    if (email) await this.sendMailSafely(email);
    return result;
  }

  async updateFlight(
    userId: string,
    flightId: string,
    input: UpdateFlightInput,
  ) {
    const contractor = await this.requireContractor(userId);
    const flight = await this.dataSource.transaction(async (manager) => {
      const current = await this.lockOwnedFlight(
        manager,
        contractor.id,
        flightId,
      );
      this.ensureFlightEditable(current);
      const departureAt = input.departureAt ?? current.departureAt;
      const arrivalAt = input.arrivalAt ?? current.arrivalAt;
      if (departureAt.getTime() <= Date.now())
        throw new AppError(
          422,
          'Departure must be in the future',
          'INVALID_FLIGHT_DATES',
        );
      if (arrivalAt <= departureAt)
        throw new AppError(
          422,
          'Arrival must be after departure',
          'INVALID_FLIGHT_DATES',
        );
      const maxWeightGrams = input.maxWeightGrams ?? current.maxWeightGrams;
      const occupied = await this.acceptedWeight(manager, flightId);
      if (maxWeightGrams < occupied)
        throw new AppError(
          409,
          'Maximum weight cannot be lower than accepted parcel weight',
          'FLIGHT_CAPACITY_BELOW_ACCEPTED_WEIGHT',
        );
      await manager.getRepository(ContractorFlightSchema).update(
        { id: flightId },
        {
          ...input,
          departureAt,
          arrivalAt,
          maxWeightGrams,
          updatedAt: new Date(),
        },
      );
      const assignedItems = await manager
        .getRepository(PostalItemSchema)
        .findBy({ contractorFlightId: flightId });
      for (const item of assignedItems) {
        await manager.getRepository(PostalItemSchema).update(
          { id: item.id },
          {
            estimatedDeliveryAt: arrivalAt,
            carrierReward: calculateReward(
              item.weightGrams,
              input.distanceKm ?? current.distanceKm,
              contractor.pricePerKg,
              contractor.pricePer100Km,
            ),
            updatedAt: new Date(),
          },
        );
        await manager.getRepository(NotificationSchema).save({
          recipientUserId: item.senderId,
          type: 'delivery_dates_changed',
          title: 'Delivery schedule changed',
          message: `The schedule changed for ${item.trackingNumber}`,
          payload: {
            postalItemId: item.id,
            flightId,
            trackingNumber: item.trackingNumber,
            changeKind: 'flight_updated',
            estimatedDeliveryAt: arrivalAt.toISOString(),
          },
          readAt: null,
        });
      }
      await this.notifyAdmins(
        manager,
        'flight_changed',
        'Flight changed',
        `${contractor.organizationName} changed flight ${current.flightNumber}`,
        {
          flightId,
          organizationName: contractor.organizationName,
          flightNumber: current.flightNumber,
        },
      );
      return manager
        .getRepository(ContractorFlightSchema)
        .findOneByOrFail({ id: flightId });
    });
    return { flight };
  }

  async cancelFlight(userId: string, flightId: string) {
    const contractor = await this.requireContractor(userId);
    await this.dataSource.transaction(async (manager) => {
      const flight = await this.lockOwnedFlight(
        manager,
        contractor.id,
        flightId,
      );
      this.ensureFlightEditable(flight);
      await manager
        .getRepository(ContractorFlightSchema)
        .update(
          { id: flightId },
          { status: 'cancelled', updatedAt: new Date() },
        );
      const items = await manager
        .getRepository(PostalItemSchema)
        .findBy({ contractorFlightId: flightId });
      for (const item of items) {
        await this.assignments.reassignExistingPostalItem(
          manager,
          item,
          item.currentStatusCode !== 'created',
          true,
        );
      }
      await this.notifyAdmins(
        manager,
        'flight_cancelled',
        'Flight cancelled',
        `${contractor.organizationName} cancelled flight ${flight.flightNumber}`,
        {
          flightId,
          organizationName: contractor.organizationName,
          flightNumber: flight.flightNumber,
        },
      );
    });
    return { flightId, status: 'cancelled' as const };
  }

  async replaceSchedule(userId: string, file: UploadedSchedule) {
    const rows = await parseScheduleWorkbook(file.buffer);
    const contractor = await this.requireContractor(userId);
    const routes = uniqueRoutes(
      rows.map(({ originCity, destinationCity }) => ({
        originCity,
        destinationCity,
      })),
    );
    await this.assertRouteCitiesHaveOffices(routes);
    const generated = await this.dataSource.transaction(async (manager) => {
      const started = await manager
        .getRepository(ContractorFlightSchema)
        .countBy({ contractorId: contractor.id, status: 'in_transit' });
      const futureFlights = await manager
        .getRepository(ContractorFlightSchema)
        .createQueryBuilder('flight')
        .where('flight.contractorId = :contractorId', {
          contractorId: contractor.id,
        })
        .andWhere('flight.status = :status', { status: 'scheduled' })
        .andWhere('flight.departureAt > :now', { now: new Date() })
        .getMany();
      const flightIds = futureFlights.map((flight) => flight.id);
      const items =
        flightIds.length === 0
          ? []
          : await manager
              .getRepository(PostalItemSchema)
              .createQueryBuilder('item')
              .where('item.contractorFlightId IN (:...flightIds)', {
                flightIds,
              })
              .getMany();
      if (flightIds.length > 0)
        await manager.getRepository(ContractorFlightSchema).delete(flightIds);
      await manager
        .getRepository(RegularFlightTemplateSchema)
        .delete({ contractorId: contractor.id });
      await manager
        .getRepository(ContractorRouteSchema)
        .delete({ contractorId: contractor.id });
      await manager
        .getRepository(ContractorRouteSchema)
        .save(
          routes.map((route) => ({ contractorId: contractor.id, ...route })),
        );
      const templates = await manager
        .getRepository(RegularFlightTemplateSchema)
        .save(rows.map((row) => ({ contractorId: contractor.id, ...row })));
      const flights = await this.generateFlights(
        manager,
        contractor.id,
        templates,
        new Date(),
      );
      let unassignedParcels = 0;
      for (const item of items) {
        const reassigned = await this.assignments.reassignExistingPostalItem(
          manager,
          item,
          item.currentStatusCode !== 'created',
          true,
        );
        if (!reassigned.assigned) unassignedParcels += 1;
      }
      await this.notifyAdmins(
        manager,
        'schedule_replaced',
        'Schedule replaced',
        `${contractor.organizationName} uploaded a new schedule`,
        {
          contractorId: contractor.id,
          organizationName: contractor.organizationName,
          fileName: file.originalname,
        },
      );
      return {
        templates: templates.length,
        flights: flights.length,
        unchangedStartedFlights: started,
        unassignedParcels,
      };
    });
    return generated;
  }

  async startFlight(userId: string, flightId: string) {
    return this.changeFlightState(userId, flightId, 'in_transit');
  }

  async completeFlight(userId: string, flightId: string) {
    return this.changeFlightState(userId, flightId, 'completed');
  }

  private async changeFlightState(
    userId: string,
    flightId: string,
    next: 'in_transit' | 'completed',
  ) {
    const contractor = await this.requireContractor(userId);
    return this.dataSource.transaction(async (manager) => {
      const flight = await this.lockOwnedFlight(
        manager,
        contractor.id,
        flightId,
      );
      if (
        (next === 'in_transit' && flight.status !== 'scheduled') ||
        (next === 'completed' && flight.status !== 'in_transit')
      ) {
        throw new AppError(
          409,
          `Flight cannot transition from ${flight.status} to ${next}`,
          'INVALID_FLIGHT_STATUS_TRANSITION',
        );
      }
      if (next === 'in_transit' && flight.departureAt.getTime() > Date.now()) {
        throw new AppError(
          409,
          'The flight cannot start before its scheduled departure',
          'FLIGHT_NOT_READY_TO_START',
        );
      }
      if (next === 'completed' && flight.arrivalAt.getTime() > Date.now()) {
        throw new AppError(
          409,
          'The flight cannot complete before its scheduled arrival',
          'FLIGHT_NOT_READY_TO_COMPLETE',
        );
      }
      await manager
        .getRepository(ContractorFlightSchema)
        .update({ id: flightId }, { status: next, updatedAt: new Date() });
      if (next === 'in_transit') {
        const missedItems = await manager
          .getRepository(PostalItemSchema)
          .findBy({
            contractorFlightId: flightId,
            carrierStatus: 'awaiting_handover',
          });
        for (const item of missedItems) {
          await this.assignments.reassignExistingPostalItem(
            manager,
            item,
            item.currentStatusCode !== 'created',
            false,
          );
        }
      }
      const items = await manager.getRepository(PostalItemSchema).findBy({
        contractorFlightId: flightId,
        carrierStatus: next === 'in_transit' ? 'accepted' : 'in_transit',
      });
      for (const item of items) {
        const postalStatus =
          next === 'in_transit' ? 'in_transit' : 'delivered_to_office';
        await manager.getRepository(PostalItemSchema).update(
          { id: item.id },
          {
            carrierStatus: next === 'in_transit' ? 'in_transit' : 'delivered',
            currentStatusCode: postalStatus,
            currentOfficeId:
              next === 'completed'
                ? item.destinationOfficeId
                : item.currentOfficeId,
            updatedAt: new Date(),
          },
        );
        await manager.getRepository(PostalItemEventSchema).save({
          postalItemId: item.id,
          statusCode: postalStatus,
          officeId:
            next === 'completed'
              ? item.destinationOfficeId
              : item.currentOfficeId,
          actorUserId: userId,
          comment: `Carrier flight ${flight.flightNumber} ${next === 'in_transit' ? 'departed' : 'arrived'}`,
        });
        await manager.getRepository(NotificationSchema).save({
          recipientUserId: item.senderId,
          type:
            next === 'in_transit'
              ? 'postal_item_in_transit'
              : 'postal_item_delivered_by_carrier',
          title:
            next === 'in_transit'
              ? 'Postal item is in transit'
              : 'Postal item arrived',
          message:
            next === 'in_transit'
              ? `Postal item ${item.trackingNumber} departed on flight ${flight.flightNumber}`
              : `Postal item ${item.trackingNumber} arrived at its destination office`,
          payload: {
            postalItemId: item.id,
            flightId: flight.id,
            trackingNumber: item.trackingNumber,
          },
          readAt: null,
        });
      }
      return { flightId, status: next, updatedPostalItems: items.length };
    });
  }

  private async requireContractor(userId: string): Promise<Contractor> {
    const contractor = await this.dataSource
      .getRepository(ContractorSchema)
      .findOneBy({ userId });
    if (!contractor)
      throw new AppError(
        404,
        'Contractor profile not found',
        'CONTRACTOR_NOT_FOUND',
      );
    return contractor;
  }

  private async lockOwnedFlight(
    manager: EntityManager,
    contractorId: string,
    flightId: string,
  ) {
    const flight = await manager
      .getRepository(ContractorFlightSchema)
      .createQueryBuilder('flight')
      .setLock('pessimistic_write')
      .where('flight.id = :flightId', { flightId })
      .andWhere('flight.contractorId = :contractorId', { contractorId })
      .getOne();
    if (!flight)
      throw new AppError(404, 'Flight not found', 'FLIGHT_NOT_FOUND');
    return flight;
  }

  private ensureFlightEditable(flight: ContractorFlight) {
    if (
      flight.status !== 'scheduled' ||
      flight.departureAt.getTime() <= Date.now()
    ) {
      throw new AppError(
        409,
        'A flight that has started cannot be changed',
        'FLIGHT_ALREADY_STARTED',
      );
    }
  }

  private async acceptedWeight(
    manager: EntityManager,
    flightId: string,
  ): Promise<number> {
    const row = await manager
      .getRepository(PostalItemSchema)
      .createQueryBuilder('item')
      .select('COALESCE(SUM(item.weightGrams),0)', 'weight')
      .where('item.contractorFlightId = :flightId', { flightId })
      .andWhere('item.carrierStatus IN (:...statuses)', {
        statuses: ['accepted', 'in_transit'] satisfies CarrierStatus[],
      })
      .getRawOne<{ weight: string }>();
    return Number(row?.weight ?? 0);
  }

  private async generateFlights(
    manager: EntityManager,
    contractorId: string,
    templates: Array<{ id: string } & ScheduleRow>,
    from: Date,
  ) {
    const results: ContractorFlight[] = [];
    for (const template of templates) {
      for (let offset = 0; offset < 3; offset += 1) {
        const year = from.getUTCFullYear();
        const baseMonth = from.getUTCMonth() + offset;
        const date = scheduleDates(template, year, baseMonth);
        if (!date || date.departureAt <= from) continue;
        const flightNumber = `CF-${template.id.slice(0, 8).toUpperCase()}-${formatDateId(date.departureAt)}`;
        const flight = await manager
          .getRepository(ContractorFlightSchema)
          .save({
            contractorId,
            templateId: template.id,
            flightNumber,
            transportType: template.transportType,
            originCity: template.originCity,
            destinationCity: template.destinationCity,
            departureAt: date.departureAt,
            arrivalAt: date.arrivalAt,
            distanceKm: template.distanceKm,
            maxWeightGrams: template.maxWeightGrams,
            status: 'scheduled',
          });
        results.push(flight);
      }
    }
    return results;
  }

  private async notifyAdmins(
    manager: EntityManager,
    type: string,
    title: string,
    message: string,
    payload: Record<string, unknown>,
  ) {
    const admins = await manager
      .getRepository(UserSchema)
      .findBy({ role: 'admin' });
    if (admins.length > 0)
      await manager.getRepository(NotificationSchema).save(
        admins.map((admin) => ({
          recipientUserId: admin.id,
          type,
          title,
          message,
          payload,
          readAt: null,
        })),
      );
  }

  private async sendMailSafely(input: {
    to: string;
    subject: string;
    text: string;
  }) {
    try {
      await this.mailService.send(input);
    } catch (error) {
      console.error('Failed to send contractor notification email', error);
    }
  }

  private async assertRouteCitiesHaveOffices(
    routes: Array<{ originCity: string; destinationCity: string }>,
  ): Promise<void> {
    const cities = [
      ...new Map(
        routes
          .flatMap(({ originCity, destinationCity }) => [
            originCity,
            destinationCity,
          ])
          .map((city) => [city.trim().toLocaleLowerCase(), city.trim()]),
      ).entries(),
    ];
    const existing = await this.dataSource
      .getRepository(PostOfficeSchema)
      .createQueryBuilder('office')
      .select('LOWER(BTRIM(office.city))', 'city')
      .where('office.city IS NOT NULL')
      .andWhere('LOWER(BTRIM(office.city)) IN (:...cities)', {
        cities: cities.map(([key]) => key),
      })
      .groupBy('LOWER(BTRIM(office.city))')
      .getRawMany<{ city: string }>();
    const existingCityKeys = new Set(existing.map(({ city }) => city));
    const missingCities = cities
      .filter(([key]) => !existingCityKeys.has(key))
      .map(([, city]) => city);

    if (missingCities.length > 0) {
      throw new AppError(
        422,
        'Post offices are required in all route cities',
        'ROUTE_CITY_HAS_NO_POST_OFFICE',
        { missingCities },
      );
    }
  }

  private toApplication(application: ContractorApplication) {
    const {
      passwordHash: _passwordHash,
      scheduleFile: _scheduleFile,
      ...safe
    } = application;
    return safe;
  }
}

function uniqueRoutes<
  T extends { originCity: string; destinationCity: string },
>(routes: T[]): T[] {
  return [
    ...new Map(
      routes.map((route) => [
        routeKey(route.originCity, route.destinationCity),
        route,
      ]),
    ).values(),
  ];
}

function routeKey(origin: string, destination: string) {
  return `${origin.trim().toLocaleLowerCase()}::${destination.trim().toLocaleLowerCase()}`;
}

function formatDateId(date: Date) {
  return date.toISOString().slice(0, 10).replaceAll('-', '');
}

function paginated<T, K extends string>(
  items: T[],
  filters: { page: number; limit: number },
  total: number,
  key: K,
): Record<K, T[]> & {
  pagination: { page: number; limit: number; total: number; pages: number };
} {
  return {
    [key]: items,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      pages: total === 0 ? 0 : Math.ceil(total / filters.limit),
    },
  } as Record<K, T[]> & {
    pagination: { page: number; limit: number; total: number; pages: number };
  };
}

function normalizeRawDates<T extends Record<string, unknown>>(row: T): T {
  const result: Record<string, unknown> = { ...row };
  for (const key of [
    'departureAt',
    'arrivalAt',
    'estimatedDeliveryAt',
    'carrierAcceptedAt',
  ]) {
    if (result[key])
      result[key] = new Date(result[key] as string | Date).toISOString();
  }
  return result as T;
}
