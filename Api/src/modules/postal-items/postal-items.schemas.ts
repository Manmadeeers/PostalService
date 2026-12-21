import { z } from 'zod';
import { POSTAL_ITEM_STATUS_CODES } from '../../database/schemas/postal-item-status.schema.js';
import { POSTAL_ITEM_PAYMENT_METHODS } from '../../database/schemas/postal-item.schema.js';

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email())
  .nullable()
  .optional()
  .transform((value) => value ?? null);

const optionalPhone = z
  .string()
  .trim()
  .min(3)
  .max(32)
  .nullable()
  .optional()
  .transform((value) => value ?? null);

const postalItemQuoteSchema = z.object({
  flightId: z.uuid(),
  estimatedDeliveryAt: z.iso.datetime(),
  shippingCost: z.string().regex(/^\d+\.\d{2}$/),
});

export const createPostalItemSchema = z.object({
  itemTypeId: z.uuid(),
  originOfficeId: z.uuid(),
  destinationOfficeId: z.uuid(),
  weightGrams: z.number().int().positive().max(2_147_483_647),
  declaredValue: z.number().finite().min(0).max(9_999_999_999.99),
  paymentMethod: z.enum(POSTAL_ITEM_PAYMENT_METHODS),
  confirmedQuote: postalItemQuoteSchema.optional(),
  recipient: z.object({
    fullName: z.string().trim().min(1).max(200),
    email: optionalEmail,
    address: z.string().trim().min(1).max(500),
    phone: optionalPhone,
  }),
});

export const createOperatorPostalItemSchema = createPostalItemSchema
  .omit({ originOfficeId: true })
  .extend({
    senderEmail: z.string().trim().toLowerCase().pipe(z.email()),
  });

export const postalItemListQuerySchema = z.object({
  scope: z.enum(['sent', 'received', 'all']).default('all'),
  status: z.enum(POSTAL_ITEM_STATUS_CODES).optional(),
  tracking: z.string().trim().min(1).max(32).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const postalItemIdParamsSchema = z.object({ id: z.uuid() });

export const trackingNumberParamsSchema = z.object({
  trackingNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^PS[A-Z0-9]{12}$/),
});

export type CreatePostalItemInput = z.infer<typeof createPostalItemSchema>;
export type PostalItemQuote = z.infer<typeof postalItemQuoteSchema>;
export type CreateOperatorPostalItemInput = z.infer<
  typeof createOperatorPostalItemSchema
>;
export type PostalItemListQuery = z.infer<typeof postalItemListQuerySchema>;
