import { randomUUID } from 'node:crypto';
import request from 'supertest';
import AppDataSource from '../src/database/data-source.js';
import { PostOfficeSchema } from '../src/database/schemas/post-office.schema.js';
import { PostalItemEventSchema } from '../src/database/schemas/postal-item-event.schema.js';
import { PostalItemTypeSchema } from '../src/database/schemas/postal-item-type.schema.js';
import { PostalItemSchema } from '../src/database/schemas/postal-item.schema.js';
import {
  UserSchema,
  type UserRole,
} from '../src/database/schemas/user.schema.js';
import { createApp } from '../src/app.js';
import { environment } from '../src/config/environment.js';
import { hashPassword } from '../src/lib/password.js';
import type {
  MailService,
  SendMailInput,
} from '../src/modules/mail/mail.service.js';

interface LoginResponse {
  user: { id: string; role: UserRole };
  accessToken: string;
}

describe('operator postal item workflow', () => {
  const suffix = randomUUID();
  const password = 'operator workflow password';
  const sentMail: SendMailInput[] = [];
  const mailService: MailService = {
    async send(input) {
      sentMail.push(input);
    },
  };
  const emails = {
    sender: `operator-sender-${suffix}@example.com`,
    recipient: `operator-recipient-${suffix}@example.com`,
    originOperator: `origin-operator-${suffix}@example.com`,
    destinationOperator: `destination-operator-${suffix}@example.com`,
    otherOperator: `other-operator-${suffix}@example.com`,
    unassignedOperator: `unassigned-operator-${suffix}@example.com`,
    admin: `operator-admin-${suffix}@example.com`,
  };

  let senderId: string;
  let originOperatorId: string;
  let originOfficeId: string;
  let destinationOfficeId: string;
  let otherOfficeId: string;
  let itemTypeId: string;
  let postalItemId: string;
  let trackingNumber: string;
  let senderToken: string;
  let originOperatorToken: string;
  let destinationOperatorToken: string;
  let otherOperatorToken: string;
  let unassignedOperatorToken: string;
  let adminToken: string;

  beforeAll(async () => {
    await AppDataSource.initialize();
    await AppDataSource.runMigrations();

    const offices = await AppDataSource.getRepository(PostOfficeSchema).save([
      {
        postIndex: `OP-O-${suffix.slice(0, 7)}`,
        address: '100 Operator Origin',
        phone: '+375290001001',
      },
      {
        postIndex: `OP-D-${suffix.slice(0, 7)}`,
        address: '200 Operator Destination',
        phone: '+375290001002',
      },
      {
        postIndex: `OP-X-${suffix.slice(0, 7)}`,
        address: '300 Unrelated Office',
        phone: '+375290001003',
      },
    ]);
    originOfficeId = offices[0]!.id;
    destinationOfficeId = offices[1]!.id;
    otherOfficeId = offices[2]!.id;

    const passwordHash = await hashPassword(password);
    const users = await AppDataSource.getRepository(UserSchema).save([
      {
        email: emails.sender,
        passwordHash,
        role: 'client',
        fullName: 'Workflow Sender',
        address: '1 Workflow Street',
        phone: '+375290001010',
        officeId: null,
      },
      {
        email: emails.recipient,
        passwordHash,
        role: 'client',
        fullName: 'Workflow Recipient',
        address: '2 Workflow Street',
        phone: '+375290001020',
        officeId: null,
      },
      {
        email: emails.originOperator,
        passwordHash,
        role: 'operator',
        fullName: 'Origin Operator',
        address: null,
        phone: '+375290001030',
        officeId: originOfficeId,
      },
      {
        email: emails.destinationOperator,
        passwordHash,
        role: 'operator',
        fullName: 'Destination Operator',
        address: null,
        phone: '+375290001040',
        officeId: destinationOfficeId,
      },
      {
        email: emails.otherOperator,
        passwordHash,
        role: 'operator',
        fullName: 'Other Operator',
        address: null,
        phone: null,
        officeId: otherOfficeId,
      },
      {
        email: emails.unassignedOperator,
        passwordHash,
        role: 'operator',
        fullName: 'Unassigned Operator',
        address: null,
        phone: null,
        officeId: null,
      },
      {
        email: emails.admin,
        passwordHash,
        role: 'admin',
        fullName: 'Operator Administrator',
        address: null,
        phone: null,
        officeId: null,
      },
    ]);
    senderId = users[0]!.id;
    originOperatorId = users[2]!.id;
    itemTypeId = (
      await AppDataSource.getRepository(PostalItemTypeSchema).findOneByOrFail({
        code: 'parcel',
      })
    ).id;

    const app = createApp({
      dataSource: AppDataSource,
      environment,
      mailService,
    });
    senderToken = await login(app, emails.sender, password);
    originOperatorToken = await login(app, emails.originOperator, password);
    destinationOperatorToken = await login(
      app,
      emails.destinationOperator,
      password,
    );
    otherOperatorToken = await login(app, emails.otherOperator, password);
    unassignedOperatorToken = await login(
      app,
      emails.unassignedOperator,
      password,
    );
    adminToken = await login(app, emails.admin, password);

    const created = await createPostalItem(app, senderToken, {
      itemTypeId,
      originOfficeId,
      destinationOfficeId,
      recipientEmail: emails.recipient,
    });
    postalItemId = created.item.id as string;
    trackingNumber = created.item.trackingNumber as string;
  });

  afterAll(async () => {
    if (!AppDataSource.isInitialized) {
      return;
    }
    await AppDataSource.getRepository(PostalItemSchema).delete({ senderId });
    await AppDataSource.getRepository(PostOfficeSchema).delete([
      { id: originOfficeId },
      { id: destinationOfficeId },
      { id: otherOfficeId },
    ]);
    for (const email of Object.values(emails)) {
      await AppDataSource.getRepository(UserSchema).delete({ email });
    }
    await AppDataSource.destroy();
  });

  it('scopes dashboards and queues to the assigned office', async () => {
    const app = createApp({
      dataSource: AppDataSource,
      environment,
      mailService,
    });

    await request(app)
      .get('/operator/dashboard')
      .set('Authorization', bearer(senderToken))
      .expect(403);
    await request(app)
      .get('/operator/dashboard')
      .set('Authorization', bearer(unassignedOperatorToken))
      .expect(403, {
        statusCode: 403,
        code: 'OPERATOR_OFFICE_REQUIRED',
        message: 'An assigned post office is required for operator access',
      });

    const dashboard = await request(app)
      .get('/operator/dashboard')
      .set('Authorization', bearer(originOperatorToken))
      .expect(200);
    expect(dashboard.body).toMatchObject({
      operator: { id: originOperatorId, role: 'operator' },
      office: { id: originOfficeId },
      summary: {
        openTasks: 1,
        processedToday: 0,
        incomingItems: 0,
        readyItems: 0,
      },
    });

    const queue = await request(app)
      .get(
        `/operator/postal-items?direction=outgoing&tracking=${trackingNumber.slice(-5)}&participant=Workflow%20Recipient`,
      )
      .set('Authorization', bearer(originOperatorToken))
      .expect(200);
    expect(queue.body.items).toEqual([
      expect.objectContaining({
        id: postalItemId,
        allowedTransitions: ['accepted', 'rejected'],
      }),
    ]);
    expect(queue.body.pagination).toMatchObject({ total: 1, pages: 1 });

    const destinationQueue = await request(app)
      .get('/operator/postal-items')
      .set('Authorization', bearer(destinationOperatorToken))
      .expect(200);
    expect(destinationQueue.body.items).toHaveLength(0);
    const unrelatedQueue = await request(app)
      .get('/operator/postal-items')
      .set('Authorization', bearer(otherOperatorToken))
      .expect(200);
    expect(unrelatedQueue.body.items).toHaveLength(0);

    await request(app)
      .get(`/operator/postal-items/${postalItemId}`)
      .set('Authorization', bearer(otherOperatorToken))
      .expect(404);
    await request(app)
      .patch(`/operator/postal-items/${postalItemId}/status`)
      .set('Authorization', bearer(destinationOperatorToken))
      .send({ status: 'accepted' })
      .expect(404);
  });

  it('enforces office-aware transitions and records the complete audit trail', async () => {
    const app = createApp({
      dataSource: AppDataSource,
      environment,
      mailService,
    });

    await request(app)
      .patch(`/operator/postal-items/${postalItemId}/status`)
      .set('Authorization', bearer(originOperatorToken))
      .send({ status: 'rejected' })
      .expect(400);

    const accepted = await updateStatus(
      app,
      originOperatorToken,
      postalItemId,
      'accepted',
      'Accepted at origin',
    );
    expect(accepted.item).toMatchObject({
      status: { code: 'accepted' },
      currentOffice: { id: originOfficeId },
      allowedTransitions: ['to_warehouse', 'returned'],
    });

    const unconfiguredRoute = await request(app)
      .patch(`/operator/postal-items/${postalItemId}/status`)
      .set('Authorization', bearer(originOperatorToken))
      .send({ status: 'to_warehouse' })
      .expect(422);
    expect(unconfiguredRoute.body.code).toBe(
      'POSTAL_ITEM_ROUTE_NOT_CONFIGURED',
    );

    const returned = await updateStatus(
      app,
      originOperatorToken,
      postalItemId,
      'returned',
      'No warehouse and carrier are configured for this legacy route',
    );
    expect(returned.item).toMatchObject({
      status: { code: 'returned', isFinal: true },
      allowedTransitions: [],
    });

    const originView = await request(app)
      .get(`/operator/postal-items/${postalItemId}`)
      .set('Authorization', bearer(originOperatorToken))
      .expect(200);
    expect(originView.body.item.allowedTransitions).toEqual([]);
    const originReadyDashboard = await request(app)
      .get('/operator/dashboard')
      .set('Authorization', bearer(originOperatorToken))
      .expect(200);
    expect(originReadyDashboard.body.summary.openTasks).toBe(0);
    const destinationReadyDashboard = await request(app)
      .get('/operator/dashboard')
      .set('Authorization', bearer(destinationOperatorToken))
      .expect(200);
    expect(destinationReadyDashboard.body.summary).toMatchObject({
      openTasks: 0,
      readyItems: 0,
    });
    await request(app)
      .patch(`/operator/postal-items/${postalItemId}/status`)
      .set('Authorization', bearer(originOperatorToken))
      .send({ status: 'returned', comment: 'Already returned' })
      .expect(409);

    expect(returned.history).toHaveLength(3);
    expect(
      await AppDataSource.getRepository(PostalItemEventSchema).countBy({
        postalItemId,
      }),
    ).toBe(3);

    const originDashboard = await request(app)
      .get('/operator/dashboard')
      .set('Authorization', bearer(originOperatorToken))
      .expect(200);
    expect(originDashboard.body.summary.processedToday).toBe(2);
    const destinationDashboard = await request(app)
      .get('/operator/dashboard')
      .set('Authorization', bearer(destinationOperatorToken))
      .expect(200);
    expect(destinationDashboard.body.summary.processedToday).toBe(0);

    expect(sentMail).toHaveLength(4);
    expect(new Set(sentMail.map((message) => message.to))).toEqual(
      new Set([emails.sender, emails.recipient]),
    );
    expect(sentMail.at(-1)?.text).toContain(trackingNumber);
    expect(sentMail.at(-1)?.text).toContain('Returned');

    await request(app)
      .delete(`/admin/users/${originOperatorId}`)
      .set('Authorization', bearer(adminToken))
      .expect(400, {
        statusCode: 400,
        code: 'USER_HAS_TRACKING_EVENTS',
        message: 'Cannot delete an operator linked to tracking history',
      });
  });

  it('commits status changes even when notification delivery fails', async () => {
    const normalApp = createApp({
      dataSource: AppDataSource,
      environment,
      mailService,
    });
    const created = await createPostalItem(normalApp, senderToken, {
      itemTypeId,
      originOfficeId,
      destinationOfficeId,
      recipientEmail: emails.recipient,
    });
    const itemId = created.item.id as string;
    const failingMailService: MailService = {
      async send() {
        throw new Error('Simulated mail failure');
      },
    };
    const failingMailApp = createApp({
      dataSource: AppDataSource,
      environment,
      mailService: failingMailService,
    });
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});

    const rejected = await updateStatus(
      failingMailApp,
      originOperatorToken,
      itemId,
      'rejected',
      'Packaging is unsafe',
    );
    errorLog.mockRestore();

    expect(rejected.item.status).toMatchObject({
      code: 'rejected',
      isFinal: true,
    });
    expect(
      await AppDataSource.getRepository(PostalItemEventSchema).countBy({
        postalItemId: itemId,
      }),
    ).toBe(2);
  });
  it('lets an unassigned admin process items across offices with an attributed history', async () => {
    const app = createApp({
      dataSource: AppDataSource,
      environment,
      mailService,
    });
    const created = await createPostalItem(app, senderToken, {
      itemTypeId,
      originOfficeId: otherOfficeId,
      destinationOfficeId,
      recipientEmail: emails.recipient,
    });
    const path = `/admin/postal-items/${created.item.id}`;
    for (const token of [senderToken, originOperatorToken]) {
      await request(app)
        .get('/admin/postal-items')
        .set('Authorization', bearer(token))
        .expect(403);
      await request(app)
        .get(path)
        .set('Authorization', bearer(token))
        .expect(403);
      await request(app)
        .patch(`${path}/status`)
        .set('Authorization', bearer(token))
        .send({ status: 'accepted' })
        .expect(403);
      await request(app)
        .post(`${path}/carrier-handoff`)
        .set('Authorization', bearer(token))
        .expect(403);
    }
    await request(app).get('/admin/postal-items').expect(401);
    await request(app)
      .get('/operator/postal-items')
      .set('Authorization', bearer(adminToken))
      .expect(403);

    const queue = await request(app)
      .get(
        `/admin/postal-items?tracking=${created.item.trackingNumber}&status=created&limit=1`,
      )
      .set('Authorization', bearer(adminToken))
      .expect(200);
    expect(queue.body.items).toMatchObject([
      { id: created.item.id, allowedTransitions: ['accepted', 'rejected'] },
    ]);
    expect(queue.body.pagination).toMatchObject({ total: 1, pages: 1 });
    const detail = await request(app)
      .get(path)
      .set('Authorization', bearer(adminToken))
      .expect(200);
    expect(detail.body.history).toHaveLength(1);

    await request(app)
      .patch(`${path}/status`)
      .set('Authorization', bearer(adminToken))
      .send({ status: 'issued' })
      .expect(409);
    await request(app)
      .patch(`${path}/status`)
      .set('Authorization', bearer(adminToken))
      .send({ status: 'rejected' })
      .expect(400);
    const rejected = await request(app)
      .patch(`${path}/status`)
      .set('Authorization', bearer(adminToken))
      .send({ status: 'rejected', comment: 'Damaged packaging' })
      .expect(200);
    expect(rejected.body.item).toMatchObject({
      status: { code: 'rejected' },
      allowedTransitions: [],
    });
    expect(rejected.body.history).toHaveLength(2);
    expect(rejected.body.history.at(-1)).toMatchObject({
      actor: { fullName: 'Operator Administrator' },
      office: { id: otherOfficeId },
      comment: 'Damaged packaging',
    });
    await request(app)
      .patch(`${path}/status`)
      .set('Authorization', bearer(adminToken))
      .send({ status: 'accepted' })
      .expect(409);
  });
});

async function login(
  app: ReturnType<typeof createApp>,
  email: string,
  password: string,
): Promise<string> {
  const response = await request(app)
    .post('/auth/login')
    .send({ email, password })
    .expect(200);
  return (response.body as LoginResponse).accessToken;
}

async function createPostalItem(
  app: ReturnType<typeof createApp>,
  token: string,
  input: {
    itemTypeId: string;
    originOfficeId: string;
    destinationOfficeId: string;
    recipientEmail: string;
  },
) {
  const response = await request(app)
    .post('/postal-items')
    .set('Authorization', bearer(token))
    .send({
      itemTypeId: input.itemTypeId,
      originOfficeId: input.originOfficeId,
      destinationOfficeId: input.destinationOfficeId,
      weightGrams: 1500,
      declaredValue: 75,
      paymentMethod: 'cash',
      recipient: {
        fullName: 'Workflow Recipient',
        email: input.recipientEmail,
        address: '2 Workflow Street',
        phone: '+375290001020',
      },
    })
    .expect(201);
  return response.body;
}

async function updateStatus(
  app: ReturnType<typeof createApp>,
  token: string,
  itemId: string,
  status: string,
  comment: string,
) {
  const response = await request(app)
    .patch(`/operator/postal-items/${itemId}/status`)
    .set('Authorization', bearer(token))
    .send({ status, comment })
    .expect(200);
  return response.body;
}

function bearer(token: string): string {
  return `Bearer ${token}`;
}
