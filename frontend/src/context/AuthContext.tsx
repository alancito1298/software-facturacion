"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  apiFetch,
  clearAuthSession,
  getStoredTokens,
  getStoredUser,
  storeAuthSession,
} from "@/lib/api-client";
import type { AuthResponse, AuthUser } from "@/types/api";

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAdmin: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const bootstrapSession = async () => {
      const { accessToken } = getStoredTokens();
      if (!accessToken) {
        if (active) setIsLoading(false);
        return;
      }

      const cached = getStoredUser() as AuthUser | null;
      if (cached && active) {
        setUser(cached);
      }

      try {
        const me = await apiFetch<AuthUser>("/auth/me");
        if (active) setUser(me);
      } catch {
        clearAuthSession();
        if (active) setUser(null);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void bootstrapSession();

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(
    async (identifier: string, password: string) => {
      const session = await apiFetch<AuthResponse>("/auth/login", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ identifier, password }),
      });
      storeAuthSession(session);
      setUser(session.user);
      router.replace("/");
    },
    [router],
  );

  const logout = useCallback(async () => {
    const { refreshToken } = getStoredTokens();
    try {
      if (refreshToken) {
        await apiFetch("/auth/logout", {
          method: "POST",
          body: JSON.stringify({ refreshToken }),
        });
      }
    } catch {
      // ignora fallos de red al cerrar sesión
    } finally {
      clearAuthSession();
      setUser(null);
      router.replace("/login");
    }
  }, [router]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAdmin: user?.role === "ADMIN",
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth debe usarse dentro de AuthProvider");
  }
  return ctx;
}
