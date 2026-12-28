import { Router } from 'express';
import type { DataSource } from 'typeorm';
import type { Environment } from '../../config/environment.js';
import { AppError } from '../../lib/app-error.js';
import { asyncHandler } from '../../lib/async-handler.js';
import { parseBody, parseQuery } from '../../lib/validation.js';
import { createAuthenticationMiddleware } from '../../middleware/authenticate.js';
import { requireAdmin } from '../../middleware/authorize.js';
import type { MailService } from '../mail/mail.service.js';
import { createPostalItemManagementRouter } from '../operator/operator.router.js';
import { OperatorService } from '../operator/operator.service.js';
import { AdminOfficesService } from './admin-offices.service.js';
import { AdminOperatorsService } from './admin-operators.service.js';
import {
  createOperatorSchema,
  createOfficeSchema,
  idParamsSchema,
  officeFiltersSchema,
  operatorFiltersSchema,
  reportFormatSchema,
  updateOfficeSchema,
  updateOperatorSchema,
  userEmailSchema,
  userFiltersSchema,
  userOfficeSchema,
  userPasswordSchema,
  userRoleSchema,
} from './admin.schemas.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminReportsService } from './admin-reports.service.js';

export function createAdminRouter(
  dataSource: DataSource,
  mailService: MailService,
  environment: Environment,
): Router {
  const router = Router();
  const users = new AdminUsersService(dataSource);
  const operators = new AdminOperatorsService(dataSource);
  const offices = new AdminOfficesService(dataSource);
  const reports = new AdminReportsService(dataSource);
  const authenticate = createAuthenticationMiddleware(dataSource, environment);

  router.use(authenticate, requireAdmin);
  router.use(
    createPostalItemManagementRouter(
      new OperatorService(dataSource, mailService),
    ),
  );

  router.get(
    '/users',
    asyncHandler(async (request, response) => {
      const filters = parseQuery(userFiltersSchema, request.query);
      response.json({ users: await users.list(filters) });
    }),
  );

  router.patch(
    '/users/:id/email',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(idParamsSchema, request.params);
      const { email } = parseBody(userEmailSchema, request.body);
      response.json({ user: await users.updateEmail(id, email) });
    }),
  );

  router.patch(
    '/users/:id/password',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(idParamsSchema, request.params);
      const { password } = parseBody(userPasswordSchema, request.body);
      response.json(await users.updatePassword(id, password));
    }),
  );

  router.patch(
    '/users/:id/role',
    asyncHandler(async (request, response) => {
      const actor = requireUser(request.user);
      const { id } = parseBody(idParamsSchema, request.params);
      const { role } = parseBody(userRoleSchema, request.body);
      response.json({
        user: await users.updateRole(actor.id, id, role),
      });
    }),
  );

  router.patch(
    '/users/:id/office',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(idParamsSchema, request.params);
      const { officeId } = parseBody(userOfficeSchema, request.body);
      response.json({
        user: await users.assignOffice(id, officeId),
      });
    }),
  );

  router.delete(
    '/users/:id',
    asyncHandler(async (request, response) => {
      const actor = requireUser(request.user);
      const { id } = parseBody(idParamsSchema, request.params);
      response.json(await users.delete(actor.id, id));
    }),
  );

  router.get(
    '/operators',
    asyncHandler(async (request, response) => {
      const filters = parseQuery(operatorFiltersSchema, request.query);
      response.json({ operators: await operators.list(filters) });
    }),
  );

  router.post(
    '/operators',
    asyncHandler(async (request, response) => {
      const input = parseBody(createOperatorSchema, request.body);
      response.status(201).json({ operator: await operators.create(input) });
    }),
  );

  router.patch(
    '/operators/:id',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(idParamsSchema, request.params);
      const input = parseBody(updateOperatorSchema, request.body);
      response.json({ operator: await operators.update(id, input) });
    }),
  );

  router.delete(
    '/operators/:id',
    asyncHandler(async (request, response) => {
      const actor = requireUser(request.user);
      const { id } = parseBody(idParamsSchema, request.params);
      response.json(await operators.delete(actor.id, id));
    }),
  );

  router.get(
    '/offices',
    asyncHandler(async (request, response) => {
      const filters = parseQuery(officeFiltersSchema, request.query);
      response.json({ offices: await offices.list(filters) });
    }),
  );

  router.post(
    '/offices',
    asyncHandler(async (request, response) => {
      const input = parseBody(createOfficeSchema, request.body);
      response.status(201).json({ office: await offices.create(input) });
    }),
  );

  router.patch(
    '/offices/:id',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(idParamsSchema, request.params);
      const input = parseBody(updateOfficeSchema, request.body);
      response.json({
        office: await offices.update(id, input),
      });
    }),
  );

  router.delete(
    '/offices/:id',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(idParamsSchema, request.params);
      response.json(await offices.delete(id));
    }),
  );

  router.get(
    '/reports/export',
    asyncHandler(async (request, response) => {
      const { format } = parseQuery(reportFormatSchema, request.query);
      const report = await reports.export(format);
      response.setHeader('Content-Type', report.contentType);
      response.setHeader(
        'Content-Disposition',
        `attachment; filename="${report.filename}"`,
      );
      response.send(report.buffer);
    }),
  );

  return router;
}

function requireUser(user: Express.Request['user']) {
  if (!user) {
    throw new AppError(
      401,
      'Authentication required',
      'AUTHENTICATION_REQUIRED',
    );
  }
  return user;
}
