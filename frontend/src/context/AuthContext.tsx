"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  apiFetch,
  clearAuthSession,
  getActiveBusinessId,
  getStoredTokens,
  getStoredUser,
  setActiveBusinessId,
  storeAuthSession,
} from "@/lib/api-client";
import type {
  AuthResponse,
  AuthUser,
  BusinessRecord,
  RegisterPayload,
} from "@/types/api";

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAdmin: boolean;
  businesses: BusinessRecord[];
  activeBusiness: BusinessRecord | null;
  switchBusiness: (businessId: string) => void;
  refreshBusinesses: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [businesses, setBusinesses] = useState<BusinessRecord[]>([]);
  const [activeBusinessIdState, setActiveBusinessIdState] = useState<
    string | null
  >(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadBusinesses = useCallback(async (currentUser: AuthUser | null) => {
    if (!currentUser) {
      setBusinesses([]);
      setActiveBusinessIdState(null);
      return;
    }
    try {
      const list = await apiFetch<BusinessRecord[]>("/businesses");
      setBusinesses(list);

      if (currentUser.role !== "ADMIN") {
        const assigned =
          currentUser.businessId ?? list[0]?.id ?? null;
        setActiveBusinessId(assigned);
        setActiveBusinessIdState(assigned);
        return;
      }

      const stored = getActiveBusinessId();
      const validStored = list.find((b) => b.id === stored)?.id;
      const nextId = validStored ?? list[0]?.id ?? null;
      setActiveBusinessId(nextId);
      setActiveBusinessIdState(nextId);
    } catch {
      setBusinesses([]);
    }
  }, []);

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
        if (active) {
          setUser(me);
          await loadBusinesses(me);
        }
      } catch {
        clearAuthSession();
        setActiveBusinessId(null);
        if (active) {
          setUser(null);
          setBusinesses([]);
          setActiveBusinessIdState(null);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void bootstrapSession();

    return () => {
      active = false;
    };
  }, [loadBusinesses]);

  const switchBusiness = useCallback(
    (businessId: string) => {
      if (user?.role !== "ADMIN") return;
      setActiveBusinessId(businessId);
      setActiveBusinessIdState(businessId);
    },
    [user?.role],
  );

  const refreshBusinesses = useCallback(async () => {
    await loadBusinesses(user);
  }, [loadBusinesses, user]);

  const login = useCallback(
    async (identifier: string, password: string) => {
      const session = await apiFetch<AuthResponse>("/auth/login", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ identifier, password }),
      });
      storeAuthSession(session);
      setUser(session.user);
      if (session.user.role !== "ADMIN" && session.user.businessId) {
        setActiveBusinessId(session.user.businessId);
        setActiveBusinessIdState(session.user.businessId);
      }
      await loadBusinesses(session.user);
      router.replace("/");
    },
    [loadBusinesses, router],
  );

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const session = await apiFetch<AuthResponse>("/auth/register", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify(payload),
      });
      storeAuthSession(session);
      setUser(session.user);
      if (session.user.businessId) {
        setActiveBusinessId(session.user.businessId);
        setActiveBusinessIdState(session.user.businessId);
      }
      await loadBusinesses(session.user);
      router.replace("/");
    },
    [loadBusinesses, router],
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
      setActiveBusinessId(null);
      setUser(null);
      setBusinesses([]);
      setActiveBusinessIdState(null);
      router.replace("/login");
    }
  }, [router]);

  const activeBusiness = useMemo(
    () =>
      businesses.find((b) => b.id === activeBusinessIdState) ??
      businesses[0] ??
      null,
    [businesses, activeBusinessIdState],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAdmin: user?.role === "ADMIN",
        businesses,
        activeBusiness,
        switchBusiness,
        refreshBusinesses,
        login,
        register,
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
