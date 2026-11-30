import { z } from 'zod';
import {
  OPERATOR_ROLES,
  USER_ROLES,
} from '../../database/schemas/user.schema.js';

const trimmedNullable = (maximum: number, minimum = 1) =>
  z.string().trim().min(minimum).max(maximum).nullable();

export const userFiltersSchema = z.object({
  role: z.enum(USER_ROLES).optional(),
  email: z.string().trim().max(320).optional(),
  name: z.string().trim().max(200).optional(),
});

export const idParamsSchema = z.object({ id: z.uuid() });

export const userEmailSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
});

export const userPasswordSchema = z.object({
  password: z.string().min(12).max(128),
});

export const userRoleSchema = z.object({ role: z.enum(USER_ROLES) });
export const userOfficeSchema = z.object({ officeId: z.uuid().nullable() });

export const operatorFiltersSchema = z.object({
  email: z.string().trim().max(320).optional(),
  name: z.string().trim().max(200).optional(),
});

export const createOperatorSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(12).max(128),
  fullName: z.string().trim().min(1).max(200),
  address: trimmedNullable(500).optional(),
  phone: trimmedNullable(32, 3).optional(),
  officeId: z.uuid().nullable().optional(),
  role: z.enum(OPERATOR_ROLES).default('operator'),
});

export const updateOperatorSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email()).optional(),
    fullName: z.string().trim().min(1).max(200).optional(),
    address: trimmedNullable(500).optional(),
    phone: trimmedNullable(32, 3).optional(),
    officeId: z.uuid().nullable().optional(),
    role: z.enum(OPERATOR_ROLES).optional(),
  })
  .refine(
    ({ email, fullName, address, phone, officeId, role }) =>
      email !== undefined ||
      fullName !== undefined ||
      address !== undefined ||
      phone !== undefined ||
      officeId !== undefined ||
      role !== undefined,
    { message: 'At least one operator field must be provided' },
  );

export const officeFiltersSchema = z.object({
  postIndex: z.string().trim().max(32).optional(),
  address: z.string().trim().max(500).optional(),
  phone: z.string().trim().max(32).optional(),
  city: z.string().trim().max(120).optional(),
  isWarehouse: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export const createOfficeSchema = z.object({
  postIndex: z.string().trim().min(1).max(32),
  address: z.string().trim().min(1).max(500),
  city: trimmedNullable(120).optional(),
  isWarehouse: z.boolean().default(false),
});

export const updateOfficeSchema = z
  .object({
    postIndex: z.string().trim().min(1).max(32).optional(),
    address: z.string().trim().min(1).max(500).optional(),
    phone: trimmedNullable(32, 3).optional(),
    city: trimmedNullable(120).optional(),
    isWarehouse: z.boolean().optional(),
  })
  .refine(
    ({ postIndex, address, phone, city, isWarehouse }) =>
      postIndex !== undefined ||
      address !== undefined ||
      phone !== undefined ||
      city !== undefined ||
      isWarehouse !== undefined,
    { message: 'At least one office field must be provided' },
  );

export const reportFormatSchema = z.object({
  format: z.enum(['csv', 'pdf', 'xlsx']),
});

export type UserFilters = z.infer<typeof userFiltersSchema>;
export type OperatorFilters = z.infer<typeof operatorFiltersSchema>;
export type CreateOperatorInput = z.infer<typeof createOperatorSchema>;
export type UpdateOperatorInput = z.infer<typeof updateOperatorSchema>;
export type OfficeFilters = z.infer<typeof officeFiltersSchema>;
export type CreateOfficeInput = z.infer<typeof createOfficeSchema>;
export type UpdateOfficeInput = z.infer<typeof updateOfficeSchema>;
