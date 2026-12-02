import { z } from 'zod';
import {
  CONTRACTOR_APPLICATION_STATUSES,
  FLIGHT_STATUSES,
  TARIFF_REQUEST_STATUSES,
} from '../../database/schemas/contractor.schema.js';
import { CARRIER_STATUSES } from '../../database/schemas/postal-item.schema.js';

const money = z.coerce.number().finite().positive().max(9_999_999_999.99);
const routeSchema = z
  .object({
    originCity: z.string().trim().min(1).max(120),
    destinationCity: z.string().trim().min(1).max(120),
  })
  .refine(
    (route) =>
      route.originCity.toLocaleLowerCase() !==
      route.destinationCity.toLocaleLowerCase(),
    { message: 'Route cities must be different' },
  );

const routesSchema = z.preprocess((value) => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}, z.array(routeSchema).min(1).max(100));
export const scheduleRowSchema = z
  .object({
    transportType: z.string().trim().min(1).max(80),
    originCity: z.string().trim().min(1).max(120),
    departureDay: z.coerce.number().int().min(1).max(31),
    departureTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    destinationCity: z.string().trim().min(1).max(120),
    arrivalDay: z.coerce.number().int().min(1).max(31),
    arrivalTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    arrivalInCurrentMonth: z.boolean(),
    distanceKm: z.coerce.number().int().positive().max(2_147_483_647),
    maxWeightGrams: z.coerce.number().int().positive().max(2_147_483_647),
  })
  .superRefine((row, context) => {
    if (
      row.originCity.toLocaleLowerCase() ===
      row.destinationCity.toLocaleLowerCase()
    ) {
      context.addIssue({
        code: 'custom',
        path: ['destinationCity'],
        message: 'Route cities must be different',
      });
    }
    if (
      row.arrivalInCurrentMonth &&
      (row.arrivalDay < row.departureDay ||
        (row.arrivalDay === row.departureDay &&
          row.arrivalTime <= row.departureTime))
    ) {
      context.addIssue({
        code: 'custom',
        path: ['arrivalInCurrentMonth'],
        message: 'Arrival must be after departure in the current month',
      });
    }
  });

export const createContractorApplicationSchema = z.object({
  organizationName: z.string().trim().min(1).max(200),
  registrationNumber: z.string().trim().min(1).max(100),
  contactPerson: z.string().trim().min(1).max(200),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  phone: z.string().trim().min(3).max(32),
  password: z.string().min(12).max(128),
  pricePerKg: money,
  pricePer100Km: money,
  routes: routesSchema,
});

export const applicationListQuerySchema = z.object({
  status: z.enum(CONTRACTOR_APPLICATION_STATUSES).optional(),
  search: z.string().trim().min(1).max(200).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const applicationDecisionSchema = z
  .object({
    decision: z.enum(['approve', 'reject']),
    comment: z.string().trim().min(1).max(1000).nullable().optional(),
  })
  .superRefine(({ decision, comment }, context) => {
    if (decision === 'reject' && !comment) {
      context.addIssue({
        code: 'custom',
        path: ['comment'],
        message: 'A rejection comment is required',
      });
    }
  });

export const idParamsSchema = z.object({ id: z.uuid() });

export const contractorParcelListQuerySchema = z.object({
  status: z.enum(CARRIER_STATUSES).optional(),
  flightId: z.uuid().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const contractorFlightListQuerySchema = z.object({
  status: z.enum(FLIGHT_STATUSES).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const updateFlightSchema = z
  .object({
    transportType: z.string().trim().min(1).max(80).optional(),
    departureAt: z.iso
      .datetime({ offset: true })
      .transform((v) => new Date(v))
      .optional(),
    arrivalAt: z.iso
      .datetime({ offset: true })
      .transform((v) => new Date(v))
      .optional(),
    distanceKm: z.number().int().positive().max(2_147_483_647).optional(),
    maxWeightGrams: z.number().int().positive().max(2_147_483_647).optional(),
  })
  .refine((input) => Object.keys(input).length > 0, {
    message: 'At least one flight field must be provided',
  });

export const tariffChangeSchema = z.object({
  pricePerKg: money,
  pricePer100Km: money,
});

export const tariffRequestListQuerySchema = z.object({
  status: z.enum(TARIFF_REQUEST_STATUSES).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const tariffDecisionSchema = z
  .object({
    decision: z.enum(['approve', 'reject']),
    comment: z.string().trim().min(1).max(1000).nullable().optional(),
  })
  .superRefine(({ decision, comment }, context) => {
    if (decision === 'reject' && !comment) {
      context.addIssue({
        code: 'custom',
        path: ['comment'],
        message: 'A rejection comment is required',
      });
    }
  });

export type CreateContractorApplicationInput = z.infer<
  typeof createContractorApplicationSchema
>;
export type ApplicationListQuery = z.infer<typeof applicationListQuerySchema>;
export type ApplicationDecisionInput = z.infer<
  typeof applicationDecisionSchema
>;
export type ContractorParcelListQuery = z.infer<
  typeof contractorParcelListQuerySchema
>;
export type ContractorFlightListQuery = z.infer<
  typeof contractorFlightListQuerySchema
>;
export type UpdateFlightInput = z.infer<typeof updateFlightSchema>;
export type TariffChangeInput = z.infer<typeof tariffChangeSchema>;
export type TariffRequestListQuery = z.infer<
  typeof tariffRequestListQuerySchema
>;
export type TariffDecisionInput = z.infer<typeof tariffDecisionSchema>;
