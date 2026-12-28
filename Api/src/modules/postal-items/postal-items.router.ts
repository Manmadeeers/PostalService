import type { MailService } from '../mail/mail.service.js';
import { Router } from 'express';
import type { DataSource } from 'typeorm';
import type { Environment } from '../../config/environment.js';
import { AppError } from '../../lib/app-error.js';
import { asyncHandler } from '../../lib/async-handler.js';
import { parseBody, parseQuery } from '../../lib/validation.js';
import { createAuthenticationMiddleware } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import {
  createPostalItemSchema,
  postalItemIdParamsSchema,
  postalItemListQuerySchema,
} from './postal-items.schemas.js';
import { PostalItemsService } from './postal-items.service.js';

export function createPostalItemsRouter(
  dataSource: DataSource,
  mailService: MailService,
  environment: Environment,
): Router {
  const router = Router();
  const postalItems = new PostalItemsService(dataSource, mailService);
  const authenticate = createAuthenticationMiddleware(dataSource, environment);

  router.use(authenticate, requireRole('client'));

  router.get(
    '/types',
    asyncHandler(async (_request, response) => {
      response.json({ types: await postalItems.listTypes() });
    }),
  );

  router.post(
    '/quote',
    asyncHandler(async (request, response) => {
      const user = requireUser(request.user);
      const input = parseBody(createPostalItemSchema, request.body);
      response.json(await postalItems.quote(user, input));
    }),
  );

  router.post(
    '/',
    asyncHandler(async (request, response) => {
      const user = requireUser(request.user);
      const input = parseBody(createPostalItemSchema, request.body);
      response.status(201).json(await postalItems.create(user, input));
    }),
  );

  router.get(
    '/',
    asyncHandler(async (request, response) => {
      const user = requireUser(request.user);
      const filters = parseQuery(postalItemListQuerySchema, request.query);
      response.json(await postalItems.list(user.id, filters));
    }),
  );

  router.get(
    '/:id',
    asyncHandler(async (request, response) => {
      const user = requireUser(request.user);
      const { id } = parseBody(postalItemIdParamsSchema, request.params);
      response.json(await postalItems.getAuthorizedItem(user.id, id));
    }),
  );

  router.post(
    '/:id/cancel',
    asyncHandler(async (request, response) => {
      const user = requireUser(request.user);
      const { id } = parseBody(postalItemIdParamsSchema, request.params);
      response.json(await postalItems.cancel(user.id, id));
    }),
  );

  return router;
}

export function createPostOfficesRouter(
  dataSource: DataSource,
  mailService: MailService,
  environment: Environment,
): Router {
  const router = Router();
  const postalItems = new PostalItemsService(dataSource, mailService);
  const authenticate = createAuthenticationMiddleware(dataSource, environment);

  router.use(authenticate);
  router.get(
    '/',
    asyncHandler(async (_request, response) => {
      response.json({ offices: await postalItems.listPostOffices() });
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
