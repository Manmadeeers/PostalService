import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

const environmentPath = [
  process.env.ENV_FILE,
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../.env'),
].find((path): path is string => Boolean(path && existsSync(path)));

if (environmentPath) {
  dotenv.config({ path: environmentPath, quiet: true });
}

const environmentSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    API_HOST: z.string().min(1).default('127.0.0.1'),
    API_PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
    TRUST_PROXY: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
    DATABASE_URL: z
      .string()
      .min(1)
      .refine(
        (value) =>
          value.startsWith('postgres://') || value.startsWith('postgresql://'),
        'DATABASE_URL must be a PostgreSQL connection URL',
      ),
    JWT_SECRET: z.string().min(32),
    JWT_ISSUER: z.string().min(1).default('postal-service-api'),
    JWT_AUDIENCE: z.string().min(1).default('postal-service-client'),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    JWT_REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(30),
    MAIL_HOST: z.string().min(1).default('127.0.0.1'),
    MAIL_PORT: z.coerce.number().int().min(1).max(65_535).default(1025),
    MAIL_SECURE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    MAIL_USER: z.string().min(1).optional(),
    MAIL_PASSWORD: z.string().min(1).optional(),
    MAIL_FROM: z
      .string()
      .min(1)
      .default('Postal Service <noreply@postal-service.local>'),
    EMAIL_VERIFICATION_URL: z
      .url()
      .default('http://localhost:5173/confirm-email'),
    EMAIL_VERIFICATION_TTL_HOURS: z.coerce
      .number()
      .int()
      .positive()
      .default(24),
    PASSWORD_RESET_URL: z.url().default('http://localhost:5173/reset-password'),
    PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(60),
  })
  .refine(
    ({ MAIL_USER, MAIL_PASSWORD }) =>
      Boolean(MAIL_USER) === Boolean(MAIL_PASSWORD),
    {
      message: 'MAIL_USER and MAIL_PASSWORD must be provided together',
      path: ['MAIL_USER'],
    },
  );

export const environment = environmentSchema.parse(process.env);
export type Environment = z.infer<typeof environmentSchema>;
