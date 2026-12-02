import { randomUUID } from 'node:crypto';
import ExcelJS from 'exceljs';
import request from 'supertest';
import AppDataSource from '../src/database/data-source.js';
import {
  ContractorApplicationSchema,
  ContractorFlightSchema,
  ContractorSchema,
} from '../src/database/schemas/contractor.schema.js';
import { PostOfficeSchema } from '../src/database/schemas/post-office.schema.js';
import { PostalItemTypeSchema } from '../src/database/schemas/postal-item-type.schema.js';
import { PostalItemSchema } from '../src/database/schemas/postal-item.schema.js';
import { UserSchema } from '../src/database/schemas/user.schema.js';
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
  let flightId: string;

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
    await AppDataSource.getRepository(UserSchema).save([
      {
        email: emails.admin,
        passwordHash,
        emailVerifiedAt: new Date(),
        role: 'admin',
        fullName: 'Contractor Admin',
        address: null,
        phone: null,
        officeId: null,
      },
      {
        email: emails.client,
        passwordHash,
        emailVerifiedAt: new Date(),
        role: 'client',
        fullName: 'Contractor Client',
        address: 'Client Address',
        phone: null,
        officeId: null,
      },
      {
        email: emails.operator,
        passwordHash,
        emailVerifiedAt: new Date(),
        role: 'operator',
        fullName: 'Contractor Operator',
        address: null,
        phone: null,
        officeId: originOfficeId,
      },
      {
        email: emails.warehouseOperator,
        passwordHash,
        emailVerifiedAt: new Date(),
        role: 'warehouse_operator',
        fullName: 'Warehouse Operator',
        address: null,
        phone: null,
        officeId: originOfficeId,
      },
      {
        email: emails.destinationOperator,
        passwordHash,
        emailVerifiedAt: new Date(),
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
      .field('pricePer100Km', '5.00')
      .field(
        'routes',
        JSON.stringify([
          { originCity: cities.origin, destinationCity: cities.destination },
        ]),
      )
      .attach('schedule', schedule, {
        filename: 'schedule.xlsx',
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      .expect(201);
    applicationId = submitted.body.application.id as string;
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

    const contractorToken = await login(app, emails.contractor, password);
    const profile = await request(app)
      .get('/contractors/profile')
      .set('Authorization', bearer(contractorToken))
      .expect(200);
    expect(profile.body.contractor).toMatchObject({
      id: contractorId,
      organizationName: 'International Carrier',
      pricePerKg: '2.50',
      pricePer100Km: '5.00',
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
    const created = await request(app)
      .post('/postal-items')
      .set('Authorization', bearer(clientToken))
      .send({
        itemTypeId: itemType.id,
        originOfficeId,
        destinationOfficeId,
        weightGrams: 2000,
        declaredValue: 10,
        paymentMethod: 'card',
        recipient: {
          fullName: 'London Recipient',
          address: 'London Address',
        },
      })
      .expect(201);
    postalItemId = created.body.item.id as string;
    expect(created.body.item.carrierAssignment).toMatchObject({
      contractorId,
      status: 'awaiting_handover',
      reward: '55.00',
      shippingCost: '55.00',
    });
    expect(created.body.item.warehouseOffice).toMatchObject({
      id: originOfficeId,
    });
    flightId = created.body.item.carrierAssignment.flightId as string;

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
    const operatorCreated = await request(app)
      .post('/operator/postal-items')
      .set('Authorization', bearer(operatorToken))
      .send({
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
      })
      .expect(201);
    operatorPostalItemId = operatorCreated.body.item.id as string;
    expect(operatorCreated.body.item.carrierAssignment).toMatchObject({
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
    const completed = await request(app)
      .post(`/contractors/flights/${flightId}/complete`)
      .set('Authorization', bearer(contractorToken))
      .expect(200);
    expect(completed.body).toMatchObject({
      status: 'completed',
      updatedPostalItems: 1,
    });
    const issued = await request(app)
      .patch(`/operator/postal-items/${postalItemId}/status`)
      .set('Authorization', bearer(destinationOperatorToken))
      .send({ status: 'issued' })
      .expect(200);
    expect(issued.body.item.status).toMatchObject({
      code: 'issued',
      isFinal: true,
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
