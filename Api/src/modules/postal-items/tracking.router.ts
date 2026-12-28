import type { MailService } from '../mail/mail.service.js';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { DataSource } from 'typeorm';
import { asyncHandler } from '../../lib/async-handler.js';
import { parseBody } from '../../lib/validation.js';
import { trackingNumberParamsSchema } from './postal-items.schemas.js';
import { PostalItemsService } from './postal-items.service.js';

export function createTrackingRouter(
  dataSource: DataSource,
  mailService: MailService,
): Router {
  const router = Router();
  const postalItems = new PostalItemsService(dataSource, mailService);

  router.get(
    '/:trackingNumber',
    rateLimit({
      windowMs: 60_000,
      limit: 60,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
    }),
    asyncHandler(async (request, response) => {
      const { trackingNumber } = parseBody(
        trackingNumberParamsSchema,
        request.params,
      );
      response.json({ tracking: await postalItems.track(trackingNumber) });
    }),
  );

  return router;
}
