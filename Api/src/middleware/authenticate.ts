import type { RequestHandler } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import type { DataSource } from 'typeorm';
import type { Environment } from '../config/environment.js';
import { AuthSessionSchema } from '../database/schemas/auth-session.schema.js';
import { UserSchema } from '../database/schemas/user.schema.js';
import { AppError } from '../lib/app-error.js';
import { asyncHandler } from '../lib/async-handler.js';

export function createAuthenticationMiddleware(
  dataSource: DataSource,
  environment: Environment,
): RequestHandler {
  return asyncHandler(async (request, _response, next) => {
    const token = extractBearerToken(request.headers.authorization);

    if (!token) {
      throw new AppError(
        401,
        'Authentication required',
        'AUTHENTICATION_REQUIRED',
      );
    }

    let payload: JwtPayload;
    try {
      const verified = jwt.verify(token, environment.JWT_SECRET, {
        algorithms: ['HS256'],
        issuer: environment.JWT_ISSUER,
        audience: environment.JWT_AUDIENCE,
      });
      if (typeof verified === 'string') {
        throw new Error('Unexpected JWT payload');
      }
      payload = verified;
    } catch {
      throw new AppError(
        401,
        'Invalid or expired access token',
        'INVALID_ACCESS_TOKEN',
      );
    }

    if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string') {
      throw new AppError(
        401,
        'Invalid or expired access token',
        'INVALID_ACCESS_TOKEN',
      );
    }

    const session = await dataSource
      .getRepository(AuthSessionSchema)
      .findOneBy({ id: payload.sid, userId: payload.sub });

    if (
      !session ||
      session.revokedAt ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      throw new AppError(
        401,
        'Session is no longer active',
        'INACTIVE_SESSION',
      );
    }

    const user = await dataSource
      .getRepository(UserSchema)
      .findOneBy({ id: payload.sub });
    if (!user) {
      throw new AppError(
        401,
        'Session is no longer active',
        'INACTIVE_SESSION',
      );
    }

    request.user = {
      id: user.id,
      email: user.email,
      emailVerified: user.emailVerifiedAt !== null,
      role: user.role,
      fullName: user.fullName,
      address: user.address,
      phone: user.phone,
      officeId: user.officeId,
      sessionId: session.id,
    };
    next();
  });
}

function extractBearerToken(authorization?: string): string | undefined {
  const [scheme, token, extra] = authorization?.trim().split(/\s+/) ?? [];
  return scheme?.toLowerCase() === 'bearer' && token && !extra
    ? token
    : undefined;
}
