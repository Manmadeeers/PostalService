import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import type { DataSource } from 'typeorm';
import type { Environment } from '../../config/environment.js';
import { AppError } from '../../lib/app-error.js';
import { asyncHandler } from '../../lib/async-handler.js';
import { parseBody, parseQuery } from '../../lib/validation.js';
import { createAuthenticationMiddleware } from '../../middleware/authenticate.js';
import { requireAdmin, requireRole } from '../../middleware/authorize.js';
import type { MailService } from '../mail/mail.service.js';
import {
  applicationDecisionSchema,
  applicationListQuerySchema,
  contractorFlightListQuerySchema,
  contractorParcelListQuerySchema,
  createContractorApplicationSchema,
  idParamsSchema,
  tariffChangeSchema,
  tariffDecisionSchema,
  tariffRequestListQuerySchema,
  updateFlightSchema,
} from './contractor.schemas.js';
import { ContractorsService } from './contractors.service.js';
import { createScheduleTemplate } from './schedule-xlsx.js';

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (
      file.mimetype !== XLSX_MIME &&
      !file.originalname.toLowerCase().endsWith('.xlsx')
    ) {
      callback(
        new AppError(
          415,
          'Only .xlsx schedule files are accepted',
          'UNSUPPORTED_SCHEDULE_FILE',
        ),
      );
      return;
    }
    callback(null, true);
  },
});
const scheduleUpload: RequestHandler = (request, response, next) => {
  upload.single('schedule')(request, response, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      next(
        new AppError(
          error.code === 'LIMIT_FILE_SIZE' ? 413 : 422,
          error.code === 'LIMIT_FILE_SIZE'
            ? 'The schedule file exceeds 5 MiB'
            : 'The schedule upload is invalid',
          error.code === 'LIMIT_FILE_SIZE'
            ? 'SCHEDULE_FILE_TOO_LARGE'
            : 'INVALID_SCHEDULE_UPLOAD',
        ),
      );
      return;
    }
    next(error);
  });
};

export function createContractorsRouter(
  dataSource: DataSource,
  mailService: MailService,
  environment: Environment,
): Router {
  const router = Router();
  const service = new ContractorsService(dataSource, mailService);
  const authenticate = createAuthenticationMiddleware(dataSource, environment);

  router.get(
    '/schedule-template',
    asyncHandler(async (_request, response) => {
      response.setHeader('Content-Type', XLSX_MIME);
      response.setHeader(
        'Content-Disposition',
        'attachment; filename="contractor-schedule-template.xlsx"',
      );
      response.send(await createScheduleTemplate());
    }),
  );
  router.post(
    '/applications',
    scheduleUpload,
    asyncHandler(async (request, response) => {
      const input = parseBody(createContractorApplicationSchema, request.body);
      response
        .status(201)
        .json(await service.submitApplication(input, request.file));
    }),
  );

  router.use(authenticate, requireRole('contractor'));
  router.get(
    '/profile',
    asyncHandler(async (request, response) => {
      response.json(await service.profile(requireUser(request.user).id));
    }),
  );
  router.get(
    '/postal-items',
    asyncHandler(async (request, response) => {
      const filters = parseQuery(
        contractorParcelListQuerySchema,
        request.query,
      );
      response.json(
        await service.listParcels(requireUser(request.user).id, filters),
      );
    }),
  );
  router.get(
    '/flights',
    asyncHandler(async (request, response) => {
      const filters = parseQuery(
        contractorFlightListQuerySchema,
        request.query,
      );
      response.json(
        await service.listFlights(requireUser(request.user).id, filters),
      );
    }),
  );
  router.patch(
    '/flights/:id',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(idParamsSchema, request.params);
      const input = parseBody(updateFlightSchema, request.body);
      response.json(
        await service.updateFlight(requireUser(request.user).id, id, input),
      );
    }),
  );
  router.delete(
    '/flights/:id',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(idParamsSchema, request.params);
      response.json(
        await service.cancelFlight(requireUser(request.user).id, id),
      );
    }),
  );
  router.post(
    '/flights/:id/start',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(idParamsSchema, request.params);
      response.json(
        await service.startFlight(requireUser(request.user).id, id),
      );
    }),
  );
  router.post(
    '/flights/:id/complete',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(idParamsSchema, request.params);
      response.json(
        await service.completeFlight(requireUser(request.user).id, id),
      );
    }),
  );
  router.put(
    '/schedule',
    scheduleUpload,
    asyncHandler(async (request, response) => {
      if (!request.file)
        throw new AppError(
          422,
          'An .xlsx schedule file is required',
          'SCHEDULE_FILE_REQUIRED',
        );
      response.json(
        await service.replaceSchedule(
          requireUser(request.user).id,
          request.file,
        ),
      );
    }),
  );
  router.post(
    '/tariff-change-requests',
    asyncHandler(async (request, response) => {
      const input = parseBody(tariffChangeSchema, request.body);
      response
        .status(201)
        .json(
          await service.requestTariffChange(
            requireUser(request.user).id,
            input,
          ),
        );
    }),
  );
  return router;
}

export function createAdminContractorsRouter(
  dataSource: DataSource,
  mailService: MailService,
  environment: Environment,
): Router {
  const router = Router();
  const service = new ContractorsService(dataSource, mailService);
  router.use(
    createAuthenticationMiddleware(dataSource, environment),
    requireAdmin,
  );
  router.get(
    '/applications',
    asyncHandler(async (request, response) => {
      response.json(
        await service.listApplications(
          parseQuery(applicationListQuerySchema, request.query),
        ),
      );
    }),
  );
  router.get(
    '/applications/:id',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(idParamsSchema, request.params);
      response.json(await service.getApplication(id));
    }),
  );
  router.get(
    '/applications/:id/schedule',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(idParamsSchema, request.params);
      const file = await service.getApplicationSchedule(id);
      response.setHeader('Content-Type', XLSX_MIME);
      response.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeFileName(file.filename)}"`,
      );
      response.send(file.buffer);
    }),
  );
  router.post(
    '/applications/:id/decision',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(idParamsSchema, request.params);
      const input = parseBody(applicationDecisionSchema, request.body);
      response.json(
        await service.decideApplication(
          requireUser(request.user).id,
          id,
          input,
        ),
      );
    }),
  );
  router.get(
    '/tariff-change-requests',
    asyncHandler(async (request, response) => {
      response.json(
        await service.listTariffRequests(
          parseQuery(tariffRequestListQuerySchema, request.query),
        ),
      );
    }),
  );
  router.post(
    '/tariff-change-requests/:id/decision',
    asyncHandler(async (request, response) => {
      const { id } = parseBody(idParamsSchema, request.params);
      response.json(
        await service.decideTariffRequest(
          requireUser(request.user).id,
          id,
          parseBody(tariffDecisionSchema, request.body),
        ),
      );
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

function safeFileName(value: string) {
  return value.replaceAll(/["\r\n\\/]/g, '_');
}
