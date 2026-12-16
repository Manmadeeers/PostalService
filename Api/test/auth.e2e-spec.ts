import { randomUUID } from 'node:crypto';
import request from 'supertest';
import AppDataSource from '../src/database/data-source.js';
import { AuthSessionSchema } from '../src/database/schemas/auth-session.schema.js';
import { UserSchema } from '../src/database/schemas/user.schema.js';
import { createApp } from '../src/app.js';
import { environment } from '../src/config/environment.js';
import { hashPassword } from '../src/lib/password.js';
import type {
  MailService,
  SendMailInput,
} from '../src/modules/mail/mail.service.js';

interface AuthResponse {
  user: {
    id: string;
    email: string;
    emailVerified: boolean;
    role: 'client' | 'admin';
    fullName: string | null;
    address: string | null;
    phone: string | null;
  };
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

describe('authentication workflow', () => {
  const email = `auth-${randomUUID()}@example.com`;
  const password = 'correct horse battery staple';
  const changedPassword = 'changed correct horse battery staple';
  const resetPassword = 'reset correct horse battery staple';
  const sentMail: SendMailInput[] = [];
  const mailService: MailService = {
    async send(input) {
      sentMail.push(input);
    },
  };

  beforeAll(async () => {
    await AppDataSource.initialize();
    await AppDataSource.runMigrations();
  });

  afterAll(async () => {
    await AppDataSource.getRepository(UserSchema).delete({ email });
    await AppDataSource.destroy();
  });

  it('registers, verifies, authenticates, and secures password recovery', async () => {
    const app = createApp({
      dataSource: AppDataSource,
      environment,
      mailService,
    });

    await request(app)
      .post('/auth/register')
      .send({ email: 'invalid', password: 'short' })
      .expect(400);

    const registration = await request(app)
      .post('/auth/register')
      .send({
        email: `  ${email.toUpperCase()}  `,
        password,
        role: 'admin',
        fullName: '  Test Client  ',
        address: '  1 Postal Street  ',
        phone: '  +375290000000  ',
      })
      .expect(201);

    expect(registration.body.user).toMatchObject({
      email,
      emailVerified: false,
      role: 'client',
      fullName: 'Test Client',
      address: '1 Postal Street',
      phone: '+375290000000',
    });
    expect(registration.body).not.toHaveProperty('accessToken');
    expect(sentMail).toHaveLength(1);

    const storedUser = await AppDataSource.getRepository(UserSchema)
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOneOrFail();
    expect(storedUser.passwordHash).toMatch(/^\$scrypt\$/);
    expect(storedUser.passwordHash).not.toContain(password);
    expect(storedUser.role).toBe('client');
    expect(
      await AppDataSource.getRepository(AuthSessionSchema).countBy({
        userId: storedUser.id,
      }),
    ).toBe(0);

    await request(app)
      .post('/auth/register')
      .send({ email, password })
      .expect(409);

    await request(app)
      .post('/auth/login')
      .send({ email, password })
      .expect(403);

    const initialVerificationToken = getToken(sentMail[0]!, 'token');
    const unknownVerificationResend = await request(app)
      .post('/auth/resend-verification-email')
      .send({ email: `missing-${randomUUID()}@example.com` })
      .expect(202);
    const verificationResend = await request(app)
      .post('/auth/resend-verification-email')
      .send({ email })
      .expect(202);
    expect(verificationResend.body).toEqual(unknownVerificationResend.body);
    expect(sentMail).toHaveLength(2);

    const verificationToken = getToken(sentMail[1]!, 'token');
    expect(verificationToken).not.toBe(initialVerificationToken);
    await request(app)
      .post('/auth/confirm-email')
      .send({ token: initialVerificationToken })
      .expect(400);
    await request(app)
      .post('/auth/confirm-email')
      .send({ token: verificationToken })
      .expect(200, { message: 'Email confirmed' });

    const firstLogin = await request(app)
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    const firstAuthentication = firstLogin.body as AuthResponse;

    const me = await request(app)
      .get('/users/me')
      .set('Authorization', `Bearer ${firstAuthentication.accessToken}`)
      .expect(200);
    expect(me.body).toEqual(firstAuthentication.user);

    const clientProfileUpdate = await request(app)
      .patch('/users/me')
      .set('Authorization', `Bearer ${firstAuthentication.accessToken}`)
      .send({
        fullName: '  Updated Client  ',
        address: '  2 Delivery Avenue  ',
        phone: null,
      })
      .expect(200);
    expect(clientProfileUpdate.body).toMatchObject({
      role: 'client',
      fullName: 'Updated Client',
      address: '2 Delivery Avenue',
      phone: null,
    });
    await request(app)
      .patch('/users/me')
      .set('Authorization', `Bearer ${firstAuthentication.accessToken}`)
      .send({})
      .expect(400);

    await AppDataSource.getRepository(UserSchema).update(
      { id: storedUser.id },
      { role: 'admin' },
    );
    const promotedMe = await request(app)
      .get('/users/me')
      .set('Authorization', `Bearer ${firstAuthentication.accessToken}`)
      .expect(200);
    expect(promotedMe.body.role).toBe('admin');

    const adminProfileUpdate = await request(app)
      .patch('/users/me')
      .set('Authorization', `Bearer ${firstAuthentication.accessToken}`)
      .send({ fullName: 'Administrator', address: null })
      .expect(200);
    expect(adminProfileUpdate.body).toMatchObject({
      role: 'admin',
      fullName: 'Administrator',
      address: null,
    });

    await expect(
      AppDataSource.query('UPDATE users SET role = $1 WHERE id = $2', [
        'dispatcher',
        storedUser.id,
      ]),
    ).rejects.toMatchObject({ code: '23514' });

    const refreshed = await request(app)
      .post('/auth/refresh-token')
      .send({ refreshToken: firstAuthentication.refreshToken })
      .expect(200);
    const refreshedAuthentication = refreshed.body as AuthResponse;
    expect(refreshedAuthentication.refreshToken).not.toBe(
      firstAuthentication.refreshToken,
    );

    await request(app)
      .post('/auth/refresh-token')
      .send({ refreshToken: firstAuthentication.refreshToken })
      .expect(401);

    const otherLogin = await request(app)
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    const otherAuthentication = otherLogin.body as AuthResponse;

    await request(app)
      .post('/auth/change-password')
      .set('Authorization', `Bearer ${refreshedAuthentication.accessToken}`)
      .send({ currentPassword: password, newPassword: changedPassword })
      .expect(200, { message: 'Password changed successfully' });

    await request(app)
      .get('/users/me')
      .set('Authorization', `Bearer ${otherAuthentication.accessToken}`)
      .expect(401);

    await request(app)
      .post('/auth/login')
      .send({ email, password })
      .expect(401);
    await request(app)
      .post('/auth/login')
      .send({ email, password: changedPassword })
      .expect(200);

    const unknownRecovery = await request(app)
      .post('/auth/forgot-password')
      .send({ email: `missing-${randomUUID()}@example.com` })
      .expect(202);
    const recovery = await request(app)
      .post('/auth/forgot-password')
      .send({ email })
      .expect(202);
    expect(recovery.body).toEqual(unknownRecovery.body);

    const resetToken = getToken(sentMail.at(-1)!, 'token');
    await request(app)
      .post('/auth/reset-password')
      .send({ token: resetToken, newPassword: resetPassword })
      .expect(200, { message: 'Password reset successfully' });

    await request(app)
      .post('/auth/reset-password')
      .send({ token: resetToken, newPassword: resetPassword })
      .expect(400);

    await request(app)
      .post('/auth/login')
      .send({ email, password: changedPassword })
      .expect(401);
    const finalLogin = await request(app)
      .post('/auth/login')
      .send({ email, password: resetPassword })
      .expect(200);
    const finalAuthentication = finalLogin.body as AuthResponse;

    await request(app)
      .post('/auth/logout')
      .set('Authorization', `Bearer ${finalAuthentication.accessToken}`)
      .expect(200, { message: 'Logged out' });
    await request(app)
      .get('/users/me')
      .set('Authorization', `Bearer ${finalAuthentication.accessToken}`)
      .expect(401);
  });

  it('lets administrators manage users, offices, and reports', async () => {
    const app = createApp({
      dataSource: AppDataSource,
      environment,
      mailService,
    });
    const managedEmail = `managed-${randomUUID()}@example.com`;
    const operatorEmail = `operator-${randomUUID()}@example.com`;
    const warehouseOperatorEmail = `warehouse-operator-${randomUUID()}@example.com`;
    const updatedOperatorEmail = `updated-operator-${randomUUID()}@example.com`;
    const operatorPassword = 'temporary operator password';
    const managedUser = await AppDataSource.getRepository(UserSchema).save({
      email: managedEmail,
      passwordHash: await hashPassword('managed account password'),
      emailVerifiedAt: new Date(),
      role: 'client',
      fullName: 'Managed Client',
      address: null,
      phone: null,
      officeId: null,
    });

    const adminLogin = await request(app)
      .post('/auth/login')
      .send({ email, password: resetPassword })
      .expect(200);
    const admin = adminLogin.body as AuthResponse;
    const authorization = `Bearer ${admin.accessToken}`;

    const createdOffice = await request(app)
      .post('/admin/offices')
      .set('Authorization', authorization)
      .send({
        postIndex: `OFF-${randomUUID().slice(0, 8)}`,
        address: '10 Admin Route',
      })
      .expect(201);
    const officeId = createdOffice.body.office.id as string;
    expect(createdOffice.body.office.phone).toBeNull();
    expect(createdOffice.body.office.isWarehouse).toBe(false);

    const missingWarehouseCity = await request(app)
      .post('/admin/offices')
      .set('Authorization', authorization)
      .send({
        postIndex: `WH-MISSING-${randomUUID().slice(0, 8)}`,
        address: 'Warehouse without city',
        isWarehouse: true,
      })
      .expect(400);
    expect(missingWarehouseCity.body.code).toBe('WAREHOUSE_CITY_REQUIRED');

    const warehouseCity = `Warehouse City ${randomUUID().slice(0, 8)}`;
    const rejectedFirstOffice = await request(app)
      .post('/admin/offices')
      .set('Authorization', authorization)
      .send({
        postIndex: `NO-WH-${randomUUID().slice(0, 8)}`,
        address: 'First office without warehouse status',
        city: warehouseCity,
        isWarehouse: false,
      })
      .expect(409);
    expect(rejectedFirstOffice.body.code).toBe(
      'FIRST_OFFICE_MUST_BE_WAREHOUSE',
    );

    const createdWarehouseOffice = await request(app)
      .post('/admin/offices')
      .set('Authorization', authorization)
      .send({
        postIndex: `WH-${randomUUID().slice(0, 8)}`,
        address: '11 Warehouse Route',
        city: warehouseCity,
        isWarehouse: true,
      })
      .expect(201);
    const warehouseOfficeId = createdWarehouseOffice.body.office.id as string;
    expect(createdWarehouseOffice.body.office.isWarehouse).toBe(true);

    const createdRegularOffice = await request(app)
      .post('/admin/offices')
      .set('Authorization', authorization)
      .send({
        postIndex: `REG-${randomUUID().slice(0, 8)}`,
        address: '12 Regular Route',
        city: warehouseCity.toLowerCase(),
        isWarehouse: false,
      })
      .expect(201);
    const regularOfficeId = createdRegularOffice.body.office.id as string;
    expect(createdRegularOffice.body.office.isWarehouse).toBe(false);

    const duplicateWarehouse = await request(app)
      .post('/admin/offices')
      .set('Authorization', authorization)
      .send({
        postIndex: `WH-DUP-${randomUUID().slice(0, 8)}`,
        address: 'Duplicate Warehouse Route',
        city: `  ${warehouseCity.toUpperCase()}  `,
        isWarehouse: true,
      })
      .expect(409);
    expect(duplicateWarehouse.body.code).toBe(
      'WAREHOUSE_ALREADY_EXISTS_IN_CITY',
    );

    const duplicateWarehouseUpdate = await request(app)
      .patch(`/admin/offices/${officeId}`)
      .set('Authorization', authorization)
      .send({ city: warehouseCity.toLowerCase(), isWarehouse: true })
      .expect(409);
    expect(duplicateWarehouseUpdate.body.code).toBe(
      'WAREHOUSE_ALREADY_EXISTS_IN_CITY',
    );

    const rejectedWarehouseOperator = await request(app)
      .post('/admin/operators')
      .set('Authorization', authorization)
      .send({
        email: `invalid-warehouse-${randomUUID()}@example.com`,
        password: operatorPassword,
        fullName: 'Invalid Warehouse Operator',
        officeId,
        role: 'warehouse_operator',
      })
      .expect(400);
    expect(rejectedWarehouseOperator.body.code).toBe(
      'WAREHOUSE_OPERATOR_REQUIRES_WAREHOUSE',
    );

    const createdWarehouseOperator = await request(app)
      .post('/admin/operators')
      .set('Authorization', authorization)
      .send({
        email: warehouseOperatorEmail,
        password: operatorPassword,
        fullName: 'Warehouse Operator',
        officeId: warehouseOfficeId,
        role: 'warehouse_operator',
      })
      .expect(201);
    const warehouseOperatorId = createdWarehouseOperator.body.operator
      .id as string;
    expect(createdWarehouseOperator.body.operator).toMatchObject({
      role: 'warehouse_operator',
      officeId: warehouseOfficeId,
    });

    const warehouseOperatorLogin = await request(app)
      .post('/auth/login')
      .send({ email: warehouseOperatorEmail, password: operatorPassword })
      .expect(200);
    await request(app)
      .get('/operator/dashboard')
      .set(
        'Authorization',
        `Bearer ${warehouseOperatorLogin.body.accessToken as string}`,
      )
      .expect(200);

    const rejectedWarehouseRemoval = await request(app)
      .patch(`/admin/offices/${warehouseOfficeId}`)
      .set('Authorization', authorization)
      .send({ isWarehouse: false })
      .expect(400);
    expect(rejectedWarehouseRemoval.body.code).toBe(
      'OFFICE_HAS_WAREHOUSE_OPERATORS',
    );

    const createdOperator = await request(app)
      .post('/admin/operators')
      .set('Authorization', authorization)
      .send({
        email: operatorEmail,
        password: operatorPassword,
        fullName: 'Managed Operator',
        address: '20 Admin Route',
        phone: '+375290000002',
        officeId,
      })
      .expect(201);
    const operatorId = createdOperator.body.operator.id as string;
    expect(createdOperator.body.operator).toMatchObject({
      email: operatorEmail,
      emailVerified: true,
      role: 'operator',
      fullName: 'Managed Operator',
      officeId,
    });

    const listedOperators = await request(app)
      .get(`/admin/operators?email=${encodeURIComponent(operatorEmail)}`)
      .set('Authorization', authorization)
      .expect(200);
    expect(listedOperators.body.operators).toHaveLength(1);

    const nonOperatorDelete = await request(app)
      .delete(`/admin/operators/${managedUser.id}`)
      .set('Authorization', authorization)
      .expect(404);
    expect(nonOperatorDelete.body.code).toBe('OPERATOR_NOT_FOUND');

    const updatedOperator = await request(app)
      .patch(`/admin/operators/${operatorId}`)
      .set('Authorization', authorization)
      .send({
        email: updatedOperatorEmail,
        fullName: 'Updated Operator',
        phone: null,
        officeId: null,
      })
      .expect(200);
    expect(updatedOperator.body.operator).toMatchObject({
      email: updatedOperatorEmail,
      fullName: 'Updated Operator',
      phone: null,
      officeId: null,
    });

    await request(app)
      .post('/auth/login')
      .send({ email: updatedOperatorEmail, password: operatorPassword })
      .expect(200);

    const listed = await request(app)
      .get(`/admin/users?email=${encodeURIComponent(managedEmail)}`)
      .set('Authorization', authorization)
      .expect(200);
    expect(listed.body.users).toHaveLength(1);

    await request(app)
      .patch(`/admin/users/${managedUser.id}/role`)
      .set('Authorization', authorization)
      .send({ role: 'operator' })
      .expect(200);
    const assigned = await request(app)
      .patch(`/admin/users/${managedUser.id}/office`)
      .set('Authorization', authorization)
      .send({ officeId })
      .expect(200);
    expect(assigned.body.user).toMatchObject({
      role: 'operator',
      officeId,
    });

    await request(app)
      .patch(`/admin/users/${admin.user.id}/role`)
      .set('Authorization', authorization)
      .send({ role: 'client' })
      .expect(400);

    const csv = await request(app)
      .get('/admin/reports/export?format=csv')
      .set('Authorization', authorization)
      .expect('Content-Type', /text\/csv/)
      .expect(200);
    expect(csv.text).toContain('Managed Client');
    expect(csv.text).toContain('Updated Operator');

    await request(app)
      .delete(`/admin/operators/${operatorId}`)
      .set('Authorization', authorization)
      .expect(200, { deletedId: operatorId });
    await request(app)
      .delete(`/admin/operators/${warehouseOperatorId}`)
      .set('Authorization', authorization)
      .expect(200, { deletedId: warehouseOperatorId });
    await request(app)
      .patch(`/admin/offices/${warehouseOfficeId}`)
      .set('Authorization', authorization)
      .send({ isWarehouse: false })
      .expect(200);

    await request(app)
      .patch(`/admin/users/${managedUser.id}/role`)
      .set('Authorization', authorization)
      .send({ role: 'client' })
      .expect(200);
    await request(app)
      .delete(`/admin/users/${managedUser.id}`)
      .set('Authorization', authorization)
      .expect(200);
    await request(app)
      .delete(`/admin/offices/${officeId}`)
      .set('Authorization', authorization)
      .expect(200);
    await request(app)
      .delete(`/admin/offices/${regularOfficeId}`)
      .set('Authorization', authorization)
      .expect(200);
    await request(app)
      .delete(`/admin/offices/${warehouseOfficeId}`)
      .set('Authorization', authorization)
      .expect(200);
  });
});

function getToken(message: SendMailInput, parameter: string): string {
  const url = message.text.match(/https?:\/\/\S+$/)?.[0];
  const token = url ? new URL(url).searchParams.get(parameter) : null;
  if (!token) {
    throw new Error(`No ${parameter} was present in the email`);
  }
  return token;
}
