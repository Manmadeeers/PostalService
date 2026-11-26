import { z } from 'zod';

const nullableTrimmedString = (maximumLength: number, minimumLength = 1) =>
  z.string().trim().min(minimumLength).max(maximumLength).nullable().optional();

export const updateProfileSchema = z
  .object({
    fullName: nullableTrimmedString(200),
    address: nullableTrimmedString(500),
    phone: nullableTrimmedString(32, 3),
  })
  .refine(
    ({ fullName, address, phone }) =>
      fullName !== undefined || address !== undefined || phone !== undefined,
    { message: 'At least one profile field must be provided' },
  );

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
