import type { RequestUser } from '../modules/auth/auth.types.js';

declare global {
  namespace Express {
    interface Request {
      user?: RequestUser;
    }
  }
}

export {};
