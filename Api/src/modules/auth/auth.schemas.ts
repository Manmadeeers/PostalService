import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email());
const strongPassword = z.string().min(12).max(128);
const opaqueToken = z.string().min(32).max(128);

export const registerSchema = z.object({
  email,
  password: strongPassword,
  fullName: z.string().trim().min(1).max(200).optional(),
  address: z.string().trim().min(1).max(500).optional(),
  phone: z.string().trim().min(3).max(32).optional(),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(4096),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(32).max(256),
});

export const confirmEmailSchema = z.object({ token: opaqueToken });
export const resendVerificationEmailSchema = z.object({ email });
export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  token: opaqueToken,
  newPassword: strongPassword,
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(4096),
    newPassword: strongPassword,
  })
  .refine(
    ({ currentPassword, newPassword }) => currentPassword !== newPassword,
    {
      message: 'New password must be different from the current password',
      path: ['newPassword'],
    },
  );

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
