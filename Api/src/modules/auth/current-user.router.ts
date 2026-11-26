import { Router } from 'express';
import type { DataSource } from 'typeorm';
import type { Environment } from '../../config/environment.js';
import { AppError } from '../../lib/app-error.js';
import { asyncHandler } from '../../lib/async-handler.js';
import { parseBody } from '../../lib/validation.js';
import { createAuthenticationMiddleware } from '../../middleware/authenticate.js';
import { updateProfileSchema } from '../users/profile.schemas.js';
import { UserProfileService } from '../users/user-profile.service.js';

export function createCurrentUserRouter(
  dataSource: DataSource,
  environment: Environment,
): Router {
  const router = Router();
  const profileService = new UserProfileService(dataSource);
  const authenticate = createAuthenticationMiddleware(dataSource, environment);

  router.get('/me', authenticate, (request, response) => {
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
      role: request.user.role,
      fullName: request.user.fullName,
      address: request.user.address,
      phone: request.user.phone,
      officeId: request.user.officeId,
    });
  });

  router.patch(
    '/me',
    authenticate,
    asyncHandler(async (request, response) => {
      if (!request.user) {
        throw new AppError(
          401,
          'Authentication required',
          'AUTHENTICATION_REQUIRED',
        );
      }

      const input = parseBody(updateProfileSchema, request.body);
      response.json(await profileService.update(request.user.id, input));
    }),
  );

  return router;
}
