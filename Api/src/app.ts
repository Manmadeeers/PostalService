import cors from 'cors';
import express, {
  type ErrorRequestHandler,
  type Express,
  type RequestHandler,
} from 'express';
import helmet from 'helmet';
import type { DataSource } from 'typeorm';
import type { Environment } from './config/environment.js';
import { AppError } from './lib/app-error.js';
import { asyncHandler } from './lib/async-handler.js';
import { createAuthRouter } from './modules/auth/auth.router.js';
import { createAdminRouter } from './modules/admin/admin.router.js';
import { createCurrentUserRouter } from './modules/auth/current-user.router.js';
import type { MailService } from './modules/mail/mail.service.js';
import { createOperatorRouter } from './modules/operator/operator.router.js';
import {
  createPostOfficesRouter,
  createPostalItemsRouter,
} from './modules/postal-items/postal-items.router.js';
import { createTrackingRouter } from './modules/postal-items/tracking.router.js';
import {
  createAdminContractorsRouter,
  createContractorsRouter,
} from './modules/contractors/contractors.router.js';
import { createNotificationsRouter } from './modules/notifications/notifications.router.js';

export interface ApplicationDependencies {
  dataSource: DataSource;
  environment: Environment;
  mailService: MailService;
}

export function createApp(dependencies: ApplicationDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
  if (dependencies.environment.TRUST_PROXY) {
    app.set('trust proxy', 1);
  }
  app.use(helmet());
  app.use(
    cors({
      origin: dependencies.environment.CORS_ORIGIN,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '32kb' }));

  app.get(
    '/health',
    asyncHandler(async (_request, response) => {
      await dependencies.dataSource.query('SELECT 1');
      response.json({ status: 'ok' });
    }),
  );
  app.use(
    '/auth',
    createAuthRouter(
      dependencies.dataSource,
      dependencies.mailService,
      dependencies.environment,
    ),
  );
  app.use(
    '/users',
    createCurrentUserRouter(dependencies.dataSource, dependencies.environment),
  );
  app.use(
    '/postal-items',
    createPostalItemsRouter(
      dependencies.dataSource,
      dependencies.mailService,
      dependencies.environment,
    ),
  );
  app.use(
    '/post-offices',
    createPostOfficesRouter(
      dependencies.dataSource,
      dependencies.mailService,
      dependencies.environment,
    ),
  );
  app.use(
    '/tracking',
    createTrackingRouter(dependencies.dataSource, dependencies.mailService),
  );
  app.use(
    '/contractors',
    createContractorsRouter(
      dependencies.dataSource,
      dependencies.mailService,
      dependencies.environment,
    ),
  );
  app.use(
    '/notifications',
    createNotificationsRouter(
      dependencies.dataSource,
      dependencies.mailService,
      dependencies.environment,
    ),
  );
  app.use(
    '/operator',
    createOperatorRouter(
      dependencies.dataSource,
      dependencies.mailService,
      dependencies.environment,
    ),
  );
  app.use(
    '/admin/contractors',
    createAdminContractorsRouter(
      dependencies.dataSource,
      dependencies.mailService,
      dependencies.environment,
    ),
  );
  app.use(
    '/admin',
    createAdminRouter(
      dependencies.dataSource,
      dependencies.mailService,
      dependencies.environment,
    ),
  );

  const notFoundHandler: RequestHandler = (_request, _response, next) => {
    next(new AppError(404, 'Route not found', 'ROUTE_NOT_FOUND'));
  };
  app.use(notFoundHandler);

  const errorHandler: ErrorRequestHandler = (
    error: unknown,
    _request,
    response,
    _next,
  ) => {
    if (error instanceof AppError) {
      response.status(error.statusCode).json({
        statusCode: error.statusCode,
        code: error.code,
        message: error.message,
        ...(error.details === undefined ? {} : { details: error.details }),
      });
      return;
    }

    if (error instanceof SyntaxError && 'body' in error) {
      response.status(400).json({
        statusCode: 400,
        code: 'INVALID_JSON',
        message: 'Request body contains invalid JSON',
      });
      return;
    }

    console.error(error);
    response.status(500).json({
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
    });
  };
  app.use(errorHandler);

  return app;
}
