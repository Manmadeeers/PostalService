import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ApiError,
  apiFileRequest,
  apiRequest,
  type AuthenticationResult,
  type DownloadedFile,
  type ProfileUpdate,
  type User,
} from "../lib/api";

const STORAGE_KEY = "postal-service.session";

interface StoredSession extends AuthenticationResult {
  expiresAt: number;
}

interface AuthContextValue {
  user: User | null;
  isReady: boolean;
  login(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
  updateProfile(profile: ProfileUpdate): Promise<User>;
  download(path: string): Promise<DownloadedFile>;
  authRequest<T>(path: string, init?: RequestInit): Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredSession(): StoredSession | null {
  try {
    const value = sessionStorage.getItem(STORAGE_KEY);
    return value ? (JSON.parse(value) as StoredSession) : null;
  } catch {
    sessionStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

function toStoredSession(result: AuthenticationResult): StoredSession {
  return { ...result, expiresAt: Date.now() + result.expiresIn * 1000 };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<StoredSession | null>(
    readStoredSession,
  );
  const [isReady, setIsReady] = useState(false);
  const sessionRef = useRef(session);
  const refreshPromise = useRef<Promise<StoredSession> | null>(null);

  const setSession = useCallback((value: StoredSession | null) => {
    sessionRef.current = value;
    setSessionState(value);
    if (value) {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    } else {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  const refresh = useCallback(async () => {
    if (refreshPromise.current) return refreshPromise.current;
    const current = sessionRef.current;
    if (!current) throw new ApiError("Authentication required", 401);

    refreshPromise.current = apiRequest<AuthenticationResult>(
      "/auth/refresh-token",
      {
        method: "POST",
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      },
    )
      .then((result) => {
        const next = toStoredSession(result);
        setSession(next);
        return next;
      })
      .catch((error) => {
        setSession(null);
        throw error;
      })
      .finally(() => {
        refreshPromise.current = null;
      });

    return refreshPromise.current;
  }, [setSession]);

  const authRequest = useCallback(
    async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
      let current = sessionRef.current;
      if (!current) throw new ApiError("Authentication required", 401);

      if (current.expiresAt <= Date.now() + 15_000) {
        current = await refresh();
      }

      const request = (accessToken: string) =>
        apiRequest<T>(path, {
          ...init,
          headers: {
            ...Object.fromEntries(new Headers(init.headers).entries()),
            Authorization: `Bearer ${accessToken}`,
          },
        });

      try {
        return await request(current.accessToken);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        const renewed = await refresh();
        return request(renewed.accessToken);
      }
    },
    [refresh],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await apiRequest<AuthenticationResult>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setSession(toStoredSession(result));
    },
    [setSession],
  );

  const logout = useCallback(async () => {
    try {
      if (sessionRef.current) {
        await authRequest<{ message: string }>("/auth/logout", {
          method: "POST",
        });
      }
    } finally {
      setSession(null);
    }
  }, [authRequest, setSession]);

  const updateProfile = useCallback(
    async (profile: ProfileUpdate) => {
      const user = await authRequest<User>("/users/me", {
        method: "PATCH",
        body: JSON.stringify(profile),
      });
      const active = sessionRef.current;
      if (active) setSession({ ...active, user });
      return user;
    },
    [authRequest, setSession],
  );

  const download = useCallback(
    async (path: string) => {
      let current = sessionRef.current;
      if (!current) throw new ApiError("Authentication required", 401);
      if (current.expiresAt <= Date.now() + 15_000) current = await refresh();

      try {
        return await apiFileRequest(path, current.accessToken);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        const renewed = await refresh();
        return apiFileRequest(path, renewed.accessToken);
      }
    },
    [refresh],
  );

  useEffect(() => {
    const bootstrap = async () => {
      const current = sessionRef.current;
      if (!current) {
        setIsReady(true);
        return;
      }
      try {
        const user = await authRequest<User>("/users/me");
        const active = sessionRef.current;
        if (active) setSession({ ...active, user });
      } catch {
        setSession(null);
      } finally {
        setIsReady(true);
      }
    };
    void bootstrap();
  }, [authRequest, setSession]);

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      isReady,
      login,
      logout,
      updateProfile,
      download,
      authRequest,
    }),
    [session, isReady, login, logout, updateProfile, download, authRequest],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
