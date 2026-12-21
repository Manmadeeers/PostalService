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

describe('client postal items', () => {
  const suffix = randomUUID();
  const password = 'postal item account password';
  const sentMail: SendMailInput[] = [];
  const mailService: MailService = {
    async send(input) {
      sentMail.push(input);
    },
  };
  const emails = {
    sender: `sender-${suffix}@example.com`,
    recipient: `recipient-${suffix}@example.com`,
    stranger: `stranger-${suffix}@example.com`,
    admin: `admin-${suffix}@example.com`,
    lateRecipient: `late-recipient-${suffix}@example.com`,
  };
  let senderId: string;
  let recipientId: string;
  let originOfficeId: string;
  let destinationOfficeId: string;
  let itemTypeId: string;
  let postalItemId: string;
  let trackingNumber: string;
  let senderToken: string;
  let recipientToken: string;
  let strangerToken: string;
  let adminToken: string;

  beforeAll(async () => {
    await AppDataSource.initialize();
    await AppDataSource.runMigrations();

    const passwordHash = await hashPassword(password);
    const users = await AppDataSource.getRepository(UserSchema).save([
      {
        email: emails.sender,
        passwordHash,
        emailVerifiedAt: new Date(),
        role: 'client',
        fullName: 'Postal Sender',
        address: '1 Sender Street',
        phone: '+375290000010',
        officeId: null,
      },
      {
        email: emails.recipient,
        passwordHash,
        emailVerifiedAt: new Date(),
        role: 'client',
        fullName: 'Postal Recipient',
        address: '2 Recipient Street',
        phone: '+375290000020',
        officeId: null,
      },
      {
        email: emails.stranger,
        passwordHash,
        emailVerifiedAt: new Date(),
        role: 'client',
        fullName: 'Unrelated Client',
        address: '3 Stranger Street',
        phone: null,
        officeId: null,
      },
      {
        email: emails.admin,
        passwordHash,
        emailVerifiedAt: new Date(),
        role: 'admin',
        fullName: 'Postal Administrator',
        address: null,
        phone: null,
        officeId: null,
      },
    ]);
    senderId = users[0]!.id;
    recipientId = users[1]!.id;

    const offices = await AppDataSource.getRepository(PostOfficeSchema).save([
      {
        postIndex: `OR-${suffix.slice(0, 8)}`,
        address: '10 Origin Avenue',
        phone: '+375290000030',
      },
      {
        postIndex: `DS-${suffix.slice(0, 8)}`,
        address: '20 Destination Avenue',
        phone: '+375290000040',
      },
    ]);
    originOfficeId = offices[0]!.id;
    destinationOfficeId = offices[1]!.id;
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
    recipientToken = await login(app, emails.recipient, password);
    strangerToken = await login(app, emails.stranger, password);
    adminToken = await login(app, emails.admin, password);
  });

  afterAll(async () => {
    await AppDataSource.getRepository(PostalItemSchema).delete({ senderId });
    await AppDataSource.getRepository(PostOfficeSchema).delete([
      { id: originOfficeId },
      { id: destinationOfficeId },
    ]);
    for (const email of Object.values(emails)) {
      await AppDataSource.getRepository(UserSchema).delete({ email });
    }
    await AppDataSource.destroy();
  });

  it('creates, lists, and protects postal item information', async () => {
    const app = createApp({
      dataSource: AppDataSource,
      environment,
      mailService,
    });

    await request(app).get('/postal-items/types').expect(401);

    const types = await request(app)
      .get('/postal-items/types')
      .set('Authorization', bearer(senderToken))
      .expect(200);
    expect(types.body.types).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: itemTypeId, code: 'parcel' }),
      ]),
    );

    await request(app).get('/post-offices').expect(401);
    const offices = await request(app)
      .get('/post-offices')
      .set('Authorization', bearer(senderToken))
      .expect(200);
    expect(offices.body.offices).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: originOfficeId }),
        expect.objectContaining({ id: destinationOfficeId }),
      ]),
    );
    const adminOffices = await request(app)
      .get('/post-offices')
      .set('Authorization', bearer(adminToken))
      .expect(200);
    expect(adminOffices.body.offices).toEqual(offices.body.offices);

    await request(app)
      .post('/postal-items')
      .set('Authorization', bearer(adminToken))
      .send({})
      .expect(403);

    await request(app)
      .post('/postal-items')
      .set('Authorization', bearer(senderToken))
      .send({
        itemTypeId: randomUUID(),
        originOfficeId,
        destinationOfficeId,
        weightGrams: 1250,
        declaredValue: 42.5,
        paymentMethod: 'cash',
        recipient: {
          fullName: 'Postal Recipient',
          email: emails.recipient,
          address: '2 Recipient Street',
        },
      })
      .expect(404, {
        statusCode: 404,
        code: 'POSTAL_ITEM_TYPE_NOT_FOUND',
        message: 'Postal item type not found',
      });

    const created = await request(app)
      .post('/postal-items')
      .set('Authorization', bearer(senderToken))
      .send({
        itemTypeId,
        originOfficeId,
        destinationOfficeId,
        weightGrams: 1250,
        declaredValue: 42.5,
        paymentMethod: 'card',
        senderId: recipientId,
        currentStatusCode: 'issued',
        recipient: {
          fullName: '  Postal Recipient  ',
          email: emails.recipient.toUpperCase(),
          address: '  2 Recipient Street  ',
          phone: '+375290000020',
        },
      })
      .expect(201);

    postalItemId = created.body.item.id as string;
    trackingNumber = created.body.item.trackingNumber as string;
    expect(trackingNumber).toMatch(/^PS[A-Z0-9]{12}$/);
    expect(created.body.item).toMatchObject({
      id: postalItemId,
      scope: 'sent',
      sender: { userId: senderId, fullName: 'Postal Sender' },
      recipient: {
        userId: recipientId,
        fullName: 'Postal Recipient',
        email: emails.recipient,
      },
      status: { code: 'created', isFinal: false },
      weightGrams: 1250,
      declaredValue: '42.50',
      paymentMethod: 'card',
    });
    expect(created.body.history).toHaveLength(1);
    expect(
      await AppDataSource.getRepository(PostalItemEventSchema).countBy({
        postalItemId,
      }),
    ).toBe(1);

    const sent = await request(app)
      .get(
        `/postal-items?scope=sent&tracking=${trackingNumber.slice(-5)}&limit=5`,
      )
      .set('Authorization', bearer(senderToken))
      .expect(200);
    expect(sent.body.items).toHaveLength(1);
    expect(sent.body.pagination).toMatchObject({
      page: 1,
      limit: 5,
      total: 1,
      pages: 1,
    });

    const received = await request(app)
      .get('/postal-items?scope=received&status=created')
      .set('Authorization', bearer(recipientToken))
      .expect(200);
    expect(received.body.items).toEqual([
      expect.objectContaining({ id: postalItemId, scope: 'received' }),
    ]);

    await request(app)
      .get(`/postal-items/${postalItemId}`)
      .set('Authorization', bearer(recipientToken))
      .expect(200);
    await request(app)
      .get(`/postal-items/${postalItemId}`)
      .set('Authorization', bearer(strangerToken))
      .expect(404);

    await request(app)
      .delete(`/admin/users/${senderId}`)
      .set('Authorization', bearer(adminToken))
      .expect(400, {
        statusCode: 400,
        code: 'USER_HAS_POSTAL_ITEMS',
        message: 'Cannot delete a user who has sent postal items',
      });
    await request(app)
      .delete(`/admin/offices/${originOfficeId}`)
      .set('Authorization', bearer(adminToken))
      .expect(400, {
        statusCode: 400,
        code: 'OFFICE_HAS_POSTAL_ITEMS',
        message: 'Cannot delete a post office linked to postal items',
      });

    const publicTracking = await request(app)
      .get(`/tracking/${trackingNumber.toLowerCase()}`)
      .expect(200);
    expect(publicTracking.body.tracking).toMatchObject({
      trackingNumber,
      status: { code: 'created' },
    });
    const publicBody = JSON.stringify(publicTracking.body);
    for (const privateValue of [
      'Postal Sender',
      'Postal Recipient',
      emails.sender,
      emails.recipient,
      '1 Sender Street',
      '2 Recipient Street',
      '+375290000010',
      '+375290000020',
      'Postal item created by client',
    ]) {
      expect(publicBody).not.toContain(privateValue);
    }
  });

  it('allows only the sender to cancel a newly created item', async () => {
    const app = createApp({
      dataSource: AppDataSource,
      environment,
      mailService,
    });

    await request(app)
      .post(`/postal-items/${postalItemId}/cancel`)
      .set('Authorization', bearer(recipientToken))
      .expect(403, {
        statusCode: 403,
        code: 'ONLY_SENDER_CAN_CANCEL',
        message: 'Only the sender can cancel this postal item',
      });

    const cancelled = await request(app)
      .post(`/postal-items/${postalItemId}/cancel`)
      .set('Authorization', bearer(senderToken))
      .expect(200);
    expect(cancelled.body.item.status).toMatchObject({
      code: 'cancelled',
      isFinal: true,
    });
    expect(cancelled.body.history).toHaveLength(2);
    expect(cancelled.body.history[1]).toMatchObject({
      status: { code: 'cancelled' },
      comment: 'Cancelled by sender',
    });

    await request(app)
      .post(`/postal-items/${postalItemId}/cancel`)
      .set('Authorization', bearer(senderToken))
      .expect(409);
    expect(
      await AppDataSource.getRepository(PostalItemEventSchema).countBy({
        postalItemId,
      }),
    ).toBe(2);
  });

  it('links existing postal items when a recipient verifies their email', async () => {
    const app = createApp({
      dataSource: AppDataSource,
      environment,
      mailService,
    });
    const created = await request(app)
      .post('/postal-items')
      .set('Authorization', bearer(senderToken))
      .send({
        itemTypeId,
        originOfficeId,
        destinationOfficeId,
        weightGrams: 300,
        declaredValue: 0,
        paymentMethod: 'cash',
        recipient: {
          fullName: 'Future Recipient',
          email: emails.lateRecipient,
          address: '30 Future Street',
        },
      })
      .expect(201);
    const itemId = created.body.item.id as string;
    expect(created.body.item.recipient.userId).toBeNull();

    await request(app)
      .post('/auth/register')
      .send({
        email: emails.lateRecipient,
        password,
        fullName: 'Future Recipient',
        address: '30 Future Street',
      })
      .expect(201);
    const verificationToken = getMailToken(sentMail.at(-1)!);
    await request(app)
      .post('/auth/confirm-email')
      .send({ token: verificationToken })
      .expect(200);

    const lateRecipientToken = await login(app, emails.lateRecipient, password);
    const received = await request(app)
      .get('/postal-items?scope=received')
      .set('Authorization', bearer(lateRecipientToken))
      .expect(200);
    expect(received.body.items).toEqual([
      expect.objectContaining({
        id: itemId,
        scope: 'received',
        recipient: expect.objectContaining({
          email: emails.lateRecipient,
        }),
      }),
    ]);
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

function bearer(token: string): string {
  return `Bearer ${token}`;
}

function getMailToken(message: SendMailInput): string {
  const url = message.text.match(/https?:\/\/\S+$/)?.[0];
  const token = url ? new URL(url).searchParams.get('token') : null;
  if (!token) {
    throw new Error('No verification token was present in the email');
  }
  return token;
}
