import { randomUUID } from 'node:crypto';
import ExcelJS from 'exceljs';
import request from 'supertest';
import AppDataSource from '../src/database/data-source.js';
import {
  ContractorApplicationSchema,
  ContractorFlightSchema,
  ContractorRouteSchema,
  ContractorSchema,
  NotificationSchema,
} from '../src/database/schemas/contractor.schema.js';
import { PostOfficeSchema } from '../src/database/schemas/post-office.schema.js';
import { PostalItemTypeSchema } from '../src/database/schemas/postal-item-type.schema.js';
import { PostalItemSchema } from '../src/database/schemas/postal-item.schema.js';
import { UserSchema } from '../src/database/schemas/user.schema.js';
import { ContractorAssignmentService } from '../src/modules/contractors/assignment.service.js';
import { createApp } from '../src/app.js';
import { environment } from '../src/config/environment.js';
import { hashPassword } from '../src/lib/password.js';
import type {
  MailService,
  SendMailInput,
} from '../src/modules/mail/mail.service.js';
import { createScheduleTemplate } from '../src/modules/contractors/schedule-xlsx.js';

describe('contractor workflow', () => {
  const suffix = randomUUID();
  const password = 'contractor workflow password';
  const cities = {
    origin: `Минск-${suffix.slice(0, 8)}`,
    destination: `Лондон-${suffix.slice(0, 8)}`,
    withoutContractor: `Осло-${suffix.slice(0, 8)}`,
    withoutRoute: `Рига-${suffix.slice(0, 8)}`,
    withoutFlight: `Таллин-${suffix.slice(0, 8)}`,
    withoutOriginOffice: `Вильнюс-${suffix.slice(0, 8)}`,
    withoutDestinationOffice: `Каунас-${suffix.slice(0, 8)}`,
  };
  const emails = {
    admin: `contractor-admin-${suffix}@example.com`,
    client: `contractor-client-${suffix}@example.com`,
    operator: `contractor-operator-${suffix}@example.com`,
    warehouseOperator: `contractor-warehouse-${suffix}@example.com`,
    destinationOperator: `contractor-destination-${suffix}@example.com`,
    contractor: `carrier-${suffix}@example.com`,
  };
  const sentMail: SendMailInput[] = [];
  const mailService: MailService = {
    async send(input) {
      sentMail.push(input);
    },
  };
  let applicationId: string;
  let contractorId: string;
  let postalItemId: string;
  let operatorPostalItemId: string;
  let originOfficeId: string;
  let destinationOfficeId: string;
  const unavailableDestinationOfficeIds: string[] = [];
  let flightId: string;
  let nearestFlightId: string;

  beforeAll(async () => {
    if (!AppDataSource.isInitialized) await AppDataSource.initialize();
    await AppDataSource.runMigrations();
  });

  afterAll(async () => {
    if (postalItemId) {
      await AppDataSource.getRepository(PostalItemSchema).delete({
        id: postalItemId,
      });
    }
    if (operatorPostalItemId) {
      await AppDataSource.getRepository(PostalItemSchema).delete({
        id: operatorPostalItemId,
      });
    }
    if (contractorId) {
      await AppDataSource.getRepository(ContractorSchema).delete({
        id: contractorId,
      });
    }
    if (applicationId) {
      await AppDataSource.getRepository(ContractorApplicationSchema).delete({
        id: applicationId,
      });
    }
    if (originOfficeId && destinationOfficeId) {
      await AppDataSource.getRepository(PostOfficeSchema).delete([
        { id: originOfficeId },
        { id: destinationOfficeId },
        ...unavailableDestinationOfficeIds.map((id) => ({ id })),
      ]);
    }
    for (const email of Object.values(emails)) {
      await AppDataSource.getRepository(UserSchema).delete({ email });
    }
    if (AppDataSource.isInitialized) await AppDataSource.destroy();
  });

  it('moderates a contractor and assigns a parcel to its regular flight', async () => {
    const passwordHash = await hashPassword(password);
    const offices = await AppDataSource.getRepository(PostOfficeSchema).save([
      {
        postIndex: `CM-${suffix.slice(0, 8)}`,
        address: '1 Minsk Street',
        city: cities.origin,
        phone: null,
        isWarehouse: true,
      },
      {
        postIndex: `CL-${suffix.slice(0, 8)}`,
        address: '1 London Street',
        city: cities.destination,
        phone: null,
      },
    ]);
    originOfficeId = offices[0]!.id;
    destinationOfficeId = offices[1]!.id;
    const unavailableDestinations = await AppDataSource.getRepository(
      PostOfficeSchema,
    ).save(
      [cities.withoutContractor, cities.withoutRoute, cities.withoutFlight].map(
        (city, index) => ({
          postIndex: `CX-${index}-${suffix.slice(0, 6)}`,
          address: `${index + 2} Unavailable Route Street`,
          city,
          phone: null,
        }),
      ),
    );
    unavailableDestinationOfficeIds.push(
      ...unavailableDestinations.map(({ id }) => id),
    );
    await AppDataSource.getRepository(UserSchema).save([
      {
        email: emails.admin,
        passwordHash,
        role: 'admin',
        fullName: 'Contractor Admin',
        address: null,
        phone: null,
        officeId: null,
      },
      {
        email: emails.client,
        passwordHash,
        role: 'client',
        fullName: 'Contractor Client',
        address: 'Client Address',
        phone: null,
        officeId: null,
      },
      {
        email: emails.operator,
        passwordHash,
        role: 'operator',
        fullName: 'Contractor Operator',
        address: null,
        phone: null,
        officeId: originOfficeId,
      },
      {
        email: emails.warehouseOperator,
        passwordHash,
        role: 'warehouse_operator',
        fullName: 'Warehouse Operator',
        address: null,
        phone: null,
        officeId: originOfficeId,
      },
      {
        email: emails.destinationOperator,
        passwordHash,
        role: 'operator',
        fullName: 'Destination Operator',
        address: null,
        phone: null,
        officeId: destinationOfficeId,
      },
    ]);

    const app = createApp({
      dataSource: AppDataSource,
      environment,
      mailService,
    });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      (await createScheduleTemplate()) as unknown as ExcelJS.Buffer,
    );
    workbook.worksheets[0]!.getCell(2, 2).value = cities.withoutOriginOffice;
    workbook.worksheets[0]!.getCell(2, 5).value =
      cities.withoutDestinationOffice;
    const missingOfficeSchedule = Buffer.from(
      await workbook.xlsx.writeBuffer(),
    );
    const missingOfficeResponse = await request(app)
      .post('/contractors/applications')
      .field('organizationName', 'International Carrier')
      .field('registrationNumber', `REG-${suffix}`)
      .field('contactPerson', 'Carrier Contact')
      .field('email', emails.contractor)
      .field('phone', '+375290001234')
      .field('password', password)
      .field('pricePerKg', '2.50')
      .field('pricePer100Km', '5.00')
      .attach('schedule', missingOfficeSchedule, {
        filename: 'schedule.xlsx',
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      .expect(422);
    expect(missingOfficeResponse.body).toMatchObject({
      code: 'ROUTE_CITY_HAS_NO_POST_OFFICE',
      details: {
        missingCities: [
          cities.withoutOriginOffice,
          cities.withoutDestinationOffice,
        ],
        missingRouteCities: [
          { city: cities.withoutOriginOffice, direction: 'departure' },
          { city: cities.withoutDestinationOffice, direction: 'arrival' },
        ],
      },
    });

    workbook.worksheets[0]!.getCell(2, 2).value = cities.origin;
    workbook.worksheets[0]!.getCell(2, 5).value = cities.destination;
    const schedule = Buffer.from(await workbook.xlsx.writeBuffer());
    const submitted = await request(app)
      .post('/contractors/applications')
      .field('organizationName', 'International Carrier')
      .field('registrationNumber', `REG-${suffix}`)
      .field('contactPerson', 'Carrier Contact')
      .field('email', emails.contractor)
      .field('phone', '+375290001234')
      .field('password', password)
      .field('pricePerKg', '2.50')
      .field('pricePer100Km', '0')
      .attach('schedule', schedule, {
        filename: 'schedule.xlsx',
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      .expect(201);
    applicationId = submitted.body.application.id as string;
    expect(submitted.body.application.pricePer100Km).toBe('0.00');
    expect(submitted.body.application.routes).toEqual([
      { originCity: cities.origin, destinationCity: cities.destination },
    ]);

    const adminToken = await login(app, emails.admin, password);
    const approved = await request(app)
      .post(`/admin/contractors/applications/${applicationId}/decision`)
      .set('Authorization', bearer(adminToken))
      .send({ decision: 'approve' })
      .expect(200);
    contractorId = approved.body.contractorId as string;
    expect(
      await AppDataSource.getRepository(ContractorRouteSchema).findBy({
        contractorId,
      }),
    ).toEqual([
      expect.objectContaining({
        originCity: cities.origin,
        destinationCity: cities.destination,
      }),
    ]);

    const flightRepository = AppDataSource.getRepository(
      ContractorFlightSchema,
    );
    const [nearestFlight, ...otherGeneratedFlights] =
      await flightRepository.find({
        where: { contractorId },
        order: { departureAt: 'ASC' },
      });
    expect(nearestFlight).toBeDefined();
    const now = Date.now();
    await flightRepository.update(
      { id: nearestFlight!.id },
      {
        departureAt: new Date(now + 24 * 60 * 60 * 1000),
        arrivalAt: new Date(now + 5 * 24 * 60 * 60 * 1000),
      },
    );
    if (otherGeneratedFlights.length > 0) {
      await flightRepository.update(
        otherGeneratedFlights.map(({ id }) => id),
        { status: 'cancelled' },
      );
    }
    const laterFlight = await flightRepository.save({
      contractorId,
      templateId: null,
      flightNumber: `LATER-${suffix.slice(0, 8)}`,
      transportType: 'Truck',
      originCity: cities.origin,
      destinationCity: cities.destination,
      departureAt: new Date(now + 2 * 24 * 60 * 60 * 1000),
      arrivalAt: new Date(now + 3 * 24 * 60 * 60 * 1000),
      distanceKm: nearestFlight!.distanceKm,
      maxWeightGrams: nearestFlight!.maxWeightGrams,
      status: 'scheduled',
    });
    nearestFlightId = nearestFlight!.id;

    const contractorToken = await login(app, emails.contractor, password);
    const directory = await request(app)
      .get('/post-offices')
      .set('Authorization', bearer(contractorToken))
      .expect(200);
    expect(directory.body.offices).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: originOfficeId, city: cities.origin }),
        expect.objectContaining({
          id: destinationOfficeId,
          city: cities.destination,
        }),
      ]),
    );
    workbook.worksheets[0]!.getCell(2, 2).value = cities.origin;
    workbook.worksheets[0]!.getCell(2, 5).value =
      cities.withoutDestinationOffice;
    workbook.worksheets[0]!.getCell(2, 4).value = 'invalid time';
    const missingOfficeReplacement = Buffer.from(
      await workbook.xlsx.writeBuffer(),
    );
    const rejectedReplacement = await request(app)
      .put('/contractors/schedule')
      .set('Authorization', bearer(contractorToken))
      .attach('schedule', missingOfficeReplacement, {
        filename: 'replacement.xlsx',
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      .expect(422);
    expect(rejectedReplacement.body).toMatchObject({
      code: 'ROUTE_CITY_HAS_NO_POST_OFFICE',
      details: {
        missingCities: [cities.withoutDestinationOffice],
        missingRouteCities: [
          { city: cities.withoutDestinationOffice, direction: 'arrival' },
        ],
      },
    });

    workbook.worksheets[0]!.getCell(2, 2).value = cities.withoutOriginOffice;
    workbook.worksheets[0]!.getCell(2, 5).value = cities.destination;
    const missingDepartureResponse = await request(app)
      .put('/contractors/schedule')
      .set('Authorization', bearer(contractorToken))
      .attach('schedule', Buffer.from(await workbook.xlsx.writeBuffer()), {
        filename: 'replacement.xlsx',
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      .expect(422);
    expect(missingDepartureResponse.body).toMatchObject({
      code: 'ROUTE_CITY_HAS_NO_POST_OFFICE',
      details: {
        missingCities: [cities.withoutOriginOffice],
        missingRouteCities: [
          { city: cities.withoutOriginOffice, direction: 'departure' },
        ],
      },
    });

    workbook.worksheets[0]!.getCell(2, 2).value = cities.origin;
    const invalidRowResponse = await request(app)
      .put('/contractors/schedule')
      .set('Authorization', bearer(contractorToken))
      .attach('schedule', Buffer.from(await workbook.xlsx.writeBuffer()), {
        filename: 'replacement.xlsx',
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      .expect(422);
    expect(invalidRowResponse.body).toMatchObject({
      code: 'INVALID_SCHEDULE_ROWS',
      details: [{ row: 2, fields: { departureTime: expect.any(Array) } }],
    });

    const profile = await request(app)
      .get('/contractors/profile')
      .set('Authorization', bearer(contractorToken))
      .expect(200);
    expect(profile.body.contractor).toMatchObject({
      id: contractorId,
      organizationName: 'International Carrier',
      pricePerKg: '2.50',
      pricePer100Km: '0.00',
    });

    const flights = await request(app)
      .get('/contractors/flights')
      .set('Authorization', bearer(contractorToken))
      .expect(200);
    expect(flights.body.flights.length).toBeGreaterThan(0);

    const clientToken = await login(app, emails.client, password);
    const itemType = await AppDataSource.getRepository(
      PostalItemTypeSchema,
    ).findOneByOrFail({ code: 'parcel' });
    await AppDataSource.getRepository(ContractorRouteSchema).save([
      {
        contractorId,
        originCity: `Другой-${suffix.slice(0, 8)}`,
        destinationCity: cities.withoutRoute,
      },
      {
        contractorId,
        originCity: cities.origin,
        destinationCity: cities.withoutFlight,
      },
    ]);
    const unavailableRoutePayload = {
      itemTypeId: itemType.id,
      originOfficeId,
      weightGrams: 2000,
      declaredValue: 10,
      paymentMethod: 'card',
      recipient: {
        fullName: 'Unavailable Route Recipient',
        address: 'Unavailable Route Address',
      },
    };
    await request(app)
      .post('/postal-items/quote')
      .set('Authorization', bearer(clientToken))
      .send({
        ...unavailableRoutePayload,
        destinationOfficeId: unavailableDestinationOfficeIds[0],
      })
      .expect(422);
    await request(app)
      .post('/postal-items')
      .set('Authorization', bearer(clientToken))
      .send({
        ...unavailableRoutePayload,
        destinationOfficeId: unavailableDestinationOfficeIds[0],
      })
      .expect(422, {
        statusCode: 422,
        code: 'NO_SUITABLE_CONTRACTOR_ROUTE',
        message: "There's no suitable route",
      });
    await request(app)
      .post('/postal-items')
      .set('Authorization', bearer(clientToken))
      .send({
        ...unavailableRoutePayload,
        destinationOfficeId: unavailableDestinationOfficeIds[1],
      })
      .expect(422, {
        statusCode: 422,
        code: 'NO_SUITABLE_CONTRACTOR_ROUTE',
        message: "There's no suitable route",
      });
    await request(app)
      .post('/postal-items')
      .set('Authorization', bearer(clientToken))
      .send({
        ...unavailableRoutePayload,
        destinationOfficeId: unavailableDestinationOfficeIds[2],
      })
      .expect(422, {
        statusCode: 422,
        code: 'NO_SUITABLE_CARRIER_FLIGHT',
        message: 'No suitable carrier flight is available for this route',
      });
    const creationInput = {
      ...unavailableRoutePayload,
      destinationOfficeId,
      recipient: {
        fullName: 'London Recipient',
        email: 'pickup@example.com',
        address: 'London Address',
      },
    };
    const itemRepository = AppDataSource.getRepository(PostalItemSchema);
    const notificationRepository =
      AppDataSource.getRepository(NotificationSchema);
    const carrierUser = await AppDataSource.getRepository(
      UserSchema,
    ).findOneByOrFail({
      email: emails.contractor,
    });
    const countItems = () => itemRepository.countBy({ originOfficeId });
    const countNotifications = () =>
      notificationRepository.countBy({
        recipientUserId: carrierUser.id,
        type: 'postal_item_assigned',
      });
    const initialItemCount = await countItems();
    const initialNotificationCount = await countNotifications();
    const quoted = await request(app)
      .post('/postal-items/quote')
      .set('Authorization', bearer(clientToken))
      .send(creationInput)
      .expect(200);
    expect(quoted.body).toEqual({
      flightId: nearestFlightId,
      shippingCost: '5.00',
      estimatedDeliveryAt: new Date(
        now + 5 * 24 * 60 * 60 * 1000,
      ).toISOString(),
    });
    expect(await countItems()).toBe(initialItemCount);
    expect(await countNotifications()).toBe(initialNotificationCount);

    await flightRepository.update(
      { id: nearestFlightId },
      { arrivalAt: new Date(now + 6 * 24 * 60 * 60 * 1000) },
    );
    await request(app)
      .post('/postal-items')
      .set('Authorization', bearer(clientToken))
      .send({ ...creationInput, confirmedQuote: quoted.body })
      .expect(409);
    expect(await countItems()).toBe(initialItemCount);
    expect(await countNotifications()).toBe(initialNotificationCount);

    const revisedQuote = await request(app)
      .post('/postal-items/quote')
      .set('Authorization', bearer(clientToken))
      .send(creationInput)
      .expect(200);
    const created = await request(app)
      .post('/postal-items')
      .set('Authorization', bearer(clientToken))
      .send({
        ...creationInput,
        confirmedQuote: revisedQuote.body,
      })
      .expect(201);
    postalItemId = created.body.item.id as string;
    expect(created.body.item.carrierAssignment).toMatchObject({
      ...revisedQuote.body,
      contractorId,
      status: 'awaiting_handover',
      reward: '5.00',
      shippingCost: '5.00',
    });
    expect(created.body.item.carrierAssignment.estimatedDeliveryAt).toBe(
      created.body.item.carrierAssignment.arrivalAt,
    );
    expect(created.body.item.warehouseOffice).toMatchObject({
      id: originOfficeId,
    });
    flightId = created.body.item.carrierAssignment.flightId as string;
    expect(flightId).toBe(nearestFlightId);

    const operatorToken = await login(app, emails.operator, password);
    const warehouseOperatorToken = await login(
      app,
      emails.warehouseOperator,
      password,
    );
    const destinationOperatorToken = await login(
      app,
      emails.destinationOperator,
      password,
    );
    await request(app)
      .post('/operator/postal-items')
      .set('Authorization', bearer(warehouseOperatorToken))
      .send({})
      .expect(403);
    const operatorInput = {
      senderEmail: emails.client,
      itemTypeId: itemType.id,
      destinationOfficeId,
      weightGrams: 1000,
      declaredValue: 5,
      paymentMethod: 'cash',
      recipient: {
        fullName: 'Second London Recipient',
        address: 'Second London Address',
      },
    };
    const operatorQuote = await request(app)
      .post('/operator/postal-items/quote')
      .set('Authorization', bearer(operatorToken))
      .send(operatorInput)
      .expect(200);
    expect(await countItems()).toBe(initialItemCount + 1);
    expect(await countNotifications()).toBe(initialNotificationCount + 1);
    const operatorCreated = await request(app)
      .post('/operator/postal-items')
      .set('Authorization', bearer(operatorToken))
      .send({ ...operatorInput, confirmedQuote: operatorQuote.body })
      .expect(201);
    operatorPostalItemId = operatorCreated.body.item.id as string;
    expect(operatorCreated.body.item.carrierAssignment).toMatchObject({
      ...operatorQuote.body,
      contractorId,
      status: 'awaiting_handover',
    });

    await request(app)
      .patch(`/operator/postal-items/${postalItemId}/status`)
      .set('Authorization', bearer(operatorToken))
      .send({ status: 'accepted' })
      .expect(200);
    await request(app)
      .patch(`/operator/postal-items/${postalItemId}/status`)
      .set('Authorization', bearer(operatorToken))
      .send({ status: 'to_warehouse' })
      .expect(200);
    const adminWarehouse = await request(app)
      .get(`/admin/postal-items/${postalItemId}`)
      .set('Authorization', bearer(adminToken))
      .expect(200);
    expect(adminWarehouse.body.item.allowedTransitions).toEqual([
      'at_warehouse',
      'returned',
    ]);
    const warehouseAccepted = await request(app)
      .patch(`/operator/postal-items/${postalItemId}/status`)
      .set('Authorization', bearer(warehouseOperatorToken))
      .send({ status: 'at_warehouse' })
      .expect(200);
    expect(warehouseAccepted.body.item).toMatchObject({
      status: { code: 'at_warehouse' },
      currentOffice: { id: originOfficeId },
      canHandoffToCarrier: true,
    });
    await request(app)
      .post(`/operator/postal-items/${postalItemId}/carrier-handoff`)
      .set('Authorization', bearer(operatorToken))
      .expect(403);
    const handedOff = await request(app)
      .post(`/operator/postal-items/${postalItemId}/carrier-handoff`)
      .set('Authorization', bearer(warehouseOperatorToken))
      .expect(200);
    expect(handedOff.body.item).toMatchObject({
      status: { code: 'handed_to_contractor' },
      carrierAssignment: { status: 'accepted' },
      canHandoffToCarrier: false,
    });

    await request(app)
      .post(`/admin/postal-items/${postalItemId}/carrier-handoff`)
      .set('Authorization', bearer(adminToken))
      .expect(409);

    const parcels = await request(app)
      .get('/contractors/postal-items?status=accepted')
      .set('Authorization', bearer(contractorToken))
      .expect(200);
    expect(parcels.body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: postalItemId,
          carrierStatus: 'accepted',
        }),
      ]),
    );

    await AppDataSource.getRepository(ContractorFlightSchema).update(
      { id: flightId },
      { departureAt: new Date(Date.now() - 2_000) },
    );
    const started = await request(app)
      .post(`/contractors/flights/${flightId}/start`)
      .set('Authorization', bearer(contractorToken))
      .expect(200);
    expect(started.body).toMatchObject({
      status: 'in_transit',
      updatedPostalItems: 1,
    });
    await AppDataSource.getRepository(ContractorFlightSchema).update(
      { id: flightId },
      { arrivalAt: new Date(Date.now() - 1_000) },
    );
    const arrivalMail = () =>
      sentMail.filter((mail) => mail.subject.includes('ready for pickup'));
    expect(arrivalMail()).toHaveLength(0);
    const completed = await request(app)
      .post(`/contractors/flights/${flightId}/complete`)
      .set('Authorization', bearer(contractorToken))
      .expect(200);
    expect(completed.body).toMatchObject({
      status: 'completed',
      updatedPostalItems: 1,
    });
    expect(arrivalMail()).toEqual([
      expect.objectContaining({
        to: 'pickup@example.com',
        subject: expect.stringContaining(created.body.item.trackingNumber),
        text: expect.stringContaining('1 London Street'),
      }),
    ]);
    await request(app)
      .get(`/tracking/${created.body.item.trackingNumber}`)
      .expect(200);
    expect(arrivalMail()).toHaveLength(1);
    const issued = await request(app)
      .patch(`/operator/postal-items/${postalItemId}/status`)
      .set('Authorization', bearer(destinationOperatorToken))
      .send({ status: 'issued' })
      .expect(200);
    expect(issued.body.item.status).toMatchObject({
      code: 'issued',
      isFinal: true,
    });

    // The second parcel reaches its office without a contractor completion request.
    await flightRepository.update(
      { id: laterFlight.id },
      {
        status: 'in_transit',
        departureAt: new Date(Date.now() - 2_000),
        arrivalAt: new Date(Date.now() - 1_000),
      },
    );
    await itemRepository.update(
      { id: operatorPostalItemId },
      {
        contractorFlightId: laterFlight.id,
        carrierStatus: 'in_transit',
        currentStatusCode: 'in_transit',
        recipientEmail: 'automatic@example.com',
      },
    );
    const assignments = new ContractorAssignmentService(
      AppDataSource,
      mailService,
    );
    await assignments.checkForArrivals();
    await assignments.checkForArrivals();
    expect(arrivalMail()).toHaveLength(2);
    expect(arrivalMail()[1]).toMatchObject({
      to: 'automatic@example.com',
      subject: expect.stringContaining(
        operatorCreated.body.item.trackingNumber,
      ),
    });

    const adminIssued = await request(app)
      .patch(`/admin/postal-items/${operatorPostalItemId}/status`)
      .set('Authorization', bearer(adminToken))
      .send({ status: 'issued' })
      .expect(200);
    expect(adminIssued.body.item.status.code).toBe('issued');
    expect(adminIssued.body.history.at(-1)).toMatchObject({
      office: { id: destinationOfficeId },
      status: { code: 'issued' },
    });

    const tariffRequest = await request(app)
      .post('/contractors/tariff-change-requests')
      .set('Authorization', bearer(contractorToken))
      .send({ pricePerKg: 3, pricePer100Km: 6 })
      .expect(201);
    await request(app)
      .post(
        `/admin/contractors/tariff-change-requests/${tariffRequest.body.request.id}/decision`,
      )
      .set('Authorization', bearer(adminToken))
      .send({ decision: 'approve' })
      .expect(200);
    const updatedProfile = await request(app)
      .get('/contractors/profile')
      .set('Authorization', bearer(contractorToken))
      .expect(200);
    expect(updatedProfile.body.contractor).toMatchObject({
      pricePerKg: '3.00',
      pricePer100Km: '6.00',
    });
    const zeroDistanceRequest = await request(app)
      .post('/contractors/tariff-change-requests')
      .set('Authorization', bearer(contractorToken))
      .send({ pricePerKg: 3, pricePer100Km: 0 })
      .expect(201);
    expect(zeroDistanceRequest.body.request.proposedPricePer100Km).toBe('0.00');
    await request(app)
      .post(
        `/admin/contractors/tariff-change-requests/${zeroDistanceRequest.body.request.id}/decision`,
      )
      .set('Authorization', bearer(adminToken))
      .send({ decision: 'approve' })
      .expect(200);
    const zeroDistanceProfile = await request(app)
      .get('/contractors/profile')
      .set('Authorization', bearer(contractorToken))
      .expect(200);
    expect(zeroDistanceProfile.body.contractor).toMatchObject({
      pricePerKg: '3.00',
      pricePer100Km: '0.00',
    });
    expect(sentMail).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ to: emails.contractor }),
      ]),
    );
  });
});

async function login(
  app: ReturnType<typeof createApp>,
  email: string,
  password: string,
) {
  const response = await request(app)
    .post('/auth/login')
    .send({ email, password })
    .expect(200);
  return response.body.accessToken as string;
}

function bearer(token: string) {
  return `Bearer ${token}`;
}
