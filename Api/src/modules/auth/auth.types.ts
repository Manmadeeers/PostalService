export interface AuthenticatedUser {
  id: string;
  email: string;
  emailVerified: boolean;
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
