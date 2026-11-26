import type { UserRole } from '../../database/schemas/user.schema.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  emailVerified: boolean;
  role: UserRole;
  fullName: string | null;
  address: string | null;
  phone: string | null;
  officeId: string | null;
}

export interface RequestUser extends AuthenticatedUser {
  sessionId: string;
}

export interface AuthenticationResult {
  user: AuthenticatedUser;
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}
