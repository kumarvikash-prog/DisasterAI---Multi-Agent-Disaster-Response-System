/**
 * Auth context — single source of truth for the current user session.
 *
 * On mount: calls /auth/me. On 401, tries /auth/refresh once, then /me again.
 * All other components read `useAuthContext()` to know who is logged in.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { UserResponse } from "../../shared/api/auth";
import { authApi } from "../../shared/api/auth";
import { ApiRequestError } from "../../shared/api/client";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  user: UserResponse | null;
  status: AuthStatus;
  /** Call after successful login or register to refresh the context. */
  revalidate: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserResponse | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const initDone = useRef(false);

  const fetchMe = useCallback(async (): Promise<UserResponse | null> => {
    try {
      return await authApi.me();
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        /* Try refresh once, then retry /me */
        try {
          await authApi.refresh();
          return await authApi.me();
        } catch {
          return null;
        }
      }
      return null;
    }
  }, []);

  const revalidate = useCallback(async () => {
    setStatus("loading");
    const me = await fetchMe();
    if (me) {
      setUser(me);
      setStatus("authenticated");
    } else {
      setUser(null);
      setStatus("unauthenticated");
    }
  }, [fetchMe]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      /* ignore — clear state regardless */
    }
    setUser(null);
    setStatus("unauthenticated");
  }, []);

  /* Run once on mount */
  useEffect(() => {
    if (initDone.current) return;
    initDone.current = true;
    revalidate();
  }, [revalidate]);

  /* Listen for session expiry triggered by API client refresh failure during background operations */
  useEffect(() => {
    const handleSessionExpired = () => {
      setUser(null);
      setStatus("unauthenticated");
    };
    window.addEventListener("auth:session-expired", handleSessionExpired);
    return () => window.removeEventListener("auth:session-expired", handleSessionExpired);
  }, []);

  return (
    <AuthContext.Provider value={{ user, status, revalidate, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuthContext must be used inside <AuthProvider>");
  return ctx;
}
