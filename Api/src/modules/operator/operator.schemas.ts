import { z } from 'zod';

export const OPERATOR_TARGET_STATUS_CODES = [
  'accepted',
  'rejected',
  'in_transit',
  'returned',
  'ready_for_pickup',
  'collected',
] as const;

export const operatorPostalItemListQuerySchema = z.object({
  status: z
    .enum([
      'created',
      'accepted',
      'in_transit',
      'ready_for_pickup',
      'collected',
      'cancelled',
      'rejected',
      'returned',
    ])
    .optional(),
  tracking: z.string().trim().min(1).max(32).optional(),
  participant: z.string().trim().min(1).max(320).optional(),
  direction: z.enum(['all', 'current', 'incoming', 'outgoing']).default('all'),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const operatorPostalItemIdParamsSchema = z.object({ id: z.uuid() });

export const updatePostalItemStatusSchema = z
  .object({
    status: z.enum(OPERATOR_TARGET_STATUS_CODES),
    comment: z
      .string()
      .trim()
      .min(1)
      .max(1000)
      .nullable()
      .optional()
      .transform((value) => value ?? null),
  })
  .superRefine(({ status, comment }, context) => {
    if ((status === 'rejected' || status === 'returned') && !comment) {
      context.addIssue({
        code: 'custom',
        path: ['comment'],
        message: `A comment is required when marking an item as ${status}`,
      });
    }
  });

export type OperatorPostalItemListQuery = z.infer<
  typeof operatorPostalItemListQuerySchema
>;
export type UpdatePostalItemStatusInput = z.infer<
  typeof updatePostalItemStatusSchema
>;
