import { Router } from 'express';
import type { DataSource } from 'typeorm';
import type { Environment } from '../../config/environment.js';
import { AppError } from '../../lib/app-error.js';
import { createAuthenticationMiddleware } from '../../middleware/authenticate.js';

export function createCurrentUserRouter(
  dataSource: DataSource,
  environment: Environment,
): Router {
  const router = Router();

  router.get(
    '/me',
    createAuthenticationMiddleware(dataSource, environment),
    (request, response) => {
      if (!request.user) {
        throw new AppError(
          401,
          'Authentication required',
          'AUTHENTICATION_REQUIRED',
        );
      }

      response.json({
        id: request.user.id,
        email: request.user.email,
        emailVerified: request.user.emailVerified,
      });
    },
  );

  return router;
}
