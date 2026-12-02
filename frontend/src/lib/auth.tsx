import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  apiFetch,
  type AuthResponse,
  getStoredAccessToken,
  setStoredAccessToken,
  type UserProfile,
} from "./api";
import { signOutNeonAuth } from "./neonAuth";

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthResponse>;
  register: (payload: {
    email: string;
    password: string;
    full_name: string;
    phone?: string;
    city?: string;
  }) => Promise<AuthResponse>;
  logout: () => Promise<void>;
  applyAuthResponse: (res: { access_token: string; user?: UserProfile }) => Promise<void>;
  verifyEmailOtp: (code: string) => Promise<UserProfile>;
  resendVerificationOtp: () => Promise<{ detail: string; already_verified: boolean }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadCurrentUser = useCallback(async () => {
    const token = getStoredAccessToken();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const me = await apiFetch<UserProfile>("/api/auth/me");
      setUser(me);
    } catch {
      setStoredAccessToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCurrentUser();
  }, [loadCurrentUser]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setStoredAccessToken(res.access_token);
    setUser(res.user);
    return res;
  }, []);

  const register = useCallback(
    async (payload: {
      email: string;
      password: string;
      full_name: string;
      phone?: string;
      city?: string;
    }) => {
      const res = await apiFetch<AuthResponse>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setStoredAccessToken(res.access_token);
      setUser(res.user);
      return res;
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch<void>("/api/auth/logout", {
        method: "POST",
        body: JSON.stringify({}),
      });
    } finally {
      await signOutNeonAuth();
      setStoredAccessToken(null);
      setUser(null);
    }
  }, []);

  const applyAuthResponse = useCallback(
    async (res: { access_token: string; user?: UserProfile }) => {
      setStoredAccessToken(res.access_token);
      if (res.user) {
        setUser(res.user);
      } else {
        await loadCurrentUser();
      }
    },
    [loadCurrentUser],
  );

  const verifyEmailOtp = useCallback(async (code: string) => {
    const updated = await apiFetch<UserProfile>("/api/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ code }),
    });
    setUser(updated);
    return updated;
  }, []);

  const resendVerificationOtp = useCallback(async () => {
    const res = await apiFetch<{ detail: string; already_verified: boolean }>(
      "/api/auth/resend-verification",
      {
        method: "POST",
        body: JSON.stringify({}),
      },
    );
    if (res.already_verified) {
      await loadCurrentUser();
    }
    return res;
  }, [loadCurrentUser]);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      login,
      register,
      logout,
      applyAuthResponse,
      verifyEmailOtp,
      resendVerificationOtp,
    }),
    [
      user,
      isLoading,
      login,
      register,
      logout,
      applyAuthResponse,
      verifyEmailOtp,
      resendVerificationOtp,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
