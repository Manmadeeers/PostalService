import type { MailService } from '../mail/mail.service.js';
import { Router } from 'express';
import type { DataSource } from 'typeorm';
import { z } from 'zod';
import type { Environment } from '../../config/environment.js';
import { NotificationSchema } from '../../database/schemas/contractor.schema.js';
import { AppError } from '../../lib/app-error.js';
import { asyncHandler } from '../../lib/async-handler.js';
import { parseBody, parseQuery } from '../../lib/validation.js';
import { createAuthenticationMiddleware } from '../../middleware/authenticate.js';
import { ContractorAssignmentService } from '../contractors/assignment.service.js';

const querySchema = z.object({
  unreadOnly: z.coerce.boolean().default(false),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
const paramsSchema = z.object({ id: z.uuid() });

export function createNotificationsRouter(
  dataSource: DataSource,
  mailService: MailService,
  environment: Environment,
) {
  const router = Router();
  const assignments = new ContractorAssignmentService(dataSource, mailService);
  router.use(createAuthenticationMiddleware(dataSource, environment));
  router.get(
    '/',
    asyncHandler(async (request, response) => {
      const user = requireUser(request.user);
      await assignments.synchronize();
      const filters = parseQuery(querySchema, request.query);
      const query = dataSource
        .getRepository(NotificationSchema)
        .createQueryBuilder('notification')
        .where('notification.recipientUserId = :userId', { userId: user.id });
      if (filters.unreadOnly) query.andWhere('notification.readAt IS NULL');
      const total = await query.clone().getCount();
      const notifications = await query
        .orderBy('notification.createdAt', 'DESC')
        .skip((filters.page - 1) * filters.limit)
        .take(filters.limit)
        .getMany();
      response.json({
        notifications,
        pagination: {
          ...filters,
          total,
          pages: total === 0 ? 0 : Math.ceil(total / filters.limit),
        },
      });
    }),
  );
  router.post(
    '/:id/read',
    asyncHandler(async (request, response) => {
      const user = requireUser(request.user);
      const { id } = parseBody(paramsSchema, request.params);
      const result = await dataSource
        .getRepository(NotificationSchema)
        .update({ id, recipientUserId: user.id }, { readAt: new Date() });
      if (!result.affected)
        throw new AppError(
          404,
          'Notification not found',
          'NOTIFICATION_NOT_FOUND',
        );
      response.json({
        notification: await dataSource
          .getRepository(NotificationSchema)
          .findOneByOrFail({ id }),
      });
    }),
  );
  return router;
}

function requireUser(user: Express.Request['user']) {
  if (!user)
    throw new AppError(
      401,
      'Authentication required',
      'AUTHENTICATION_REQUIRED',
    );
  return user;
}
