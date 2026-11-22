import type { RequestHandler } from 'express';
import type { UserRole } from '../database/schemas/user.schema.js';
import { AppError } from '../lib/app-error.js';

export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  return (request, _response, next) => {
    if (!request.user) {
      next(
        new AppError(401, 'Authentication required', 'AUTHENTICATION_REQUIRED'),
      );
      return;
    }

    if (!allowedRoles.includes(request.user.role)) {
      next(
        new AppError(
          403,
          'You do not have permission to access this resource',
          'INSUFFICIENT_PERMISSIONS',
        ),
      );
      return;
    }

    next();
  };
}

export const requireAdmin = requireRole('admin');
