import { Router } from 'express';
import type { DataSource } from 'typeorm';
import type { Environment } from '../../config/environment.js';
import { AppError } from '../../lib/app-error.js';
import { asyncHandler } from '../../lib/async-handler.js';
import { parseBody, parseQuery } from '../../lib/validation.js';
import { createAuthenticationMiddleware } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import type { MailService } from '../mail/mail.service.js';
import {
  operatorPostalItemIdParamsSchema,
  operatorPostalItemListQuerySchema,
  updatePostalItemStatusSchema,
} from './operator.schemas.js';
import { OperatorService } from './operator.service.js';

export function createOperatorRouter(
  dataSource: DataSource,
  mailService: MailService,
  environment: Environment,
): Router {
  const router = Router();
  const operatorService = new OperatorService(dataSource, mailService);
  const authenticate = createAuthenticationMiddleware(dataSource, environment);

  router.use(authenticate, requireRole('operator'));

  router.get(
    '/dashboard',
    asyncHandler(async (request, response) => {
      response.json(await operatorService.dashboard(requireUser(request.user)));
    }),
  );

  router.get(
    '/postal-items',
    asyncHandler(async (request, response) => {
      const filters = parseQuery(
        operatorPostalItemListQuerySchema,
        request.query,
      );
      response.json(
        await operatorService.list(requireUser(request.user), filters),
      );
    }),
  );

  router.get(
    '/postal-items/:id',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(
        operatorPostalItemIdParamsSchema,
        request.params,
      );
      response.json(await operatorService.get(requireUser(request.user), id));
    }),
  );

  router.patch(
    '/postal-items/:id/status',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(
        operatorPostalItemIdParamsSchema,
        request.params,
      );
      const input = parseBody(updatePostalItemStatusSchema, request.body);
      response.json(
        await operatorService.updateStatus(
          requireUser(request.user),
          id,
          input,
        ),
      );
    }),
  );

  router.post(
    '/postal-items/:id/carrier-handoff',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(
        operatorPostalItemIdParamsSchema,
        request.params,
      );
      response.json(
        await operatorService.handoffToCarrier(requireUser(request.user), id),
      );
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
