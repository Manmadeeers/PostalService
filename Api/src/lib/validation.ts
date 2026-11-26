import { z } from 'zod';
import { AppError } from './app-error.js';

export function parseBody<T extends z.ZodType>(
  schema: T,
  body: unknown,
): z.output<T> {
  const result = schema.safeParse(body);

  if (!result.success) {
    throw new AppError(
      400,
      'Request validation failed',
      'VALIDATION_ERROR',
      z.flattenError(result.error),
    );
  }

  return result.data;
}

export function parseQuery<T extends z.ZodType>(
  schema: T,
  query: unknown,
): z.output<T> {
  return parseBody(schema, query);
}
