const API_URL = (
  import.meta.env.VITE_API_URL ?? "http://127.0.0.1:3000"
).replace(/\/$/, "");

export interface User {
  id: string;
  email: string;
  emailVerified: boolean;
  role: UserRole;
  fullName: string | null;
  address: string | null;
  phone: string | null;
  officeId: string | null;
}

export type UserRole = "client" | "operator" | "support" | "admin";

export interface DownloadedFile {
  blob: Blob;
  contentDisposition: string | null;
}

export interface ProfileUpdate {
  fullName?: string | null;
  address?: string | null;
  phone?: string | null;
}

export interface AuthenticationResult {
  user: User;
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number;
}

interface ErrorBody {
  code?: string;
  message?: string;
  details?: unknown;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(
      "We could not reach the Postal Service. Check your connection and try again.",
      0,
      "NETWORK_ERROR",
    );
  }

  const body = (await response.json().catch(() => null)) as
    ErrorBody | T | null;
  if (!response.ok) {
    const error = body as ErrorBody | null;
    throw new ApiError(
      error?.message ?? "Something went wrong. Please try again.",
      response.status,
      error?.code,
      error?.details,
    );
  }
  return body as T;
}

export async function apiFileRequest(
  path: string,
  accessToken: string,
): Promise<DownloadedFile> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    throw new ApiError(
      "We could not reach the Postal Service. Check your connection and try again.",
      0,
      "NETWORK_ERROR",
    );
  }

  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as ErrorBody | null;
    throw new ApiError(
      error?.message ?? "The file could not be downloaded.",
      response.status,
      error?.code,
      error?.details,
    );
  }

  return {
    blob: await response.blob(),
    contentDisposition: response.headers.get("Content-Disposition"),
  };
}

export function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}
