import type { AuthResponse } from "@/types/api";

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"}/api/v1`;

const ACCESS_TOKEN_KEY = "ferreteria_access_token";
const REFRESH_TOKEN_KEY = "ferreteria_refresh_token";
const USER_KEY = "ferreteria_user";
const ACTIVE_BUSINESS_KEY = "ferreteria_active_business_id";

export function getActiveBusinessId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACTIVE_BUSINESS_KEY);
}

export function setActiveBusinessId(businessId: string | null) {
  if (typeof window === "undefined") return;
  if (businessId) {
    window.localStorage.setItem(ACTIVE_BUSINESS_KEY, businessId);
  } else {
    window.localStorage.removeItem(ACTIVE_BUSINESS_KEY);
  }
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getStoredTokens() {
  if (typeof window === "undefined") {
    return { accessToken: null, refreshToken: null };
  }
  return {
    accessToken: window.localStorage.getItem(ACCESS_TOKEN_KEY),
    refreshToken: window.localStorage.getItem(REFRESH_TOKEN_KEY),
  };
}

export function storeAuthSession(session: AuthResponse) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ACCESS_TOKEN_KEY, session.accessToken);
  window.localStorage.setItem(REFRESH_TOKEN_KEY, session.refreshToken);
  window.localStorage.setItem(USER_KEY, JSON.stringify(session.user));
}

export function clearAuthSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}

export function getStoredUser() {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function tryRefreshAccessToken(): Promise<string | null> {
  const { refreshToken } = getStoredTokens();
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) {
          clearAuthSession();
          return null;
        }
        const data = (await res.json()) as AuthResponse;
        storeAuthSession(data);
        return data.accessToken;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {},
): Promise<T> {
  const { skipAuth, headers, ...rest } = options;
  const { accessToken } = getStoredTokens();

  const buildHeaders = (token: string | null) => {
    const activeBusinessId = getActiveBusinessId();
    return {
      "Content-Type": "application/json",
      ...(headers ?? {}),
      ...(!skipAuth && token ? { Authorization: `Bearer ${token}` } : {}),
      ...(!skipAuth && activeBusinessId
        ? { "X-Business-Id": activeBusinessId }
        : {}),
    };
  };

  let response = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: buildHeaders(accessToken),
  });

  if (response.status === 401 && !skipAuth) {
    const newAccessToken = await tryRefreshAccessToken();
    if (newAccessToken) {
      response = await fetch(`${API_BASE}${path}`, {
        ...rest,
        headers: buildHeaders(newAccessToken),
      });
    }
  }

  if (!response.ok) {
    let message = `Error HTTP ${response.status}`;
    try {
      const errBody = (await response.json()) as {
        message?: string | string[];
      };
      if (Array.isArray(errBody.message)) {
        message = errBody.message.join(". ");
      } else if (typeof errBody.message === "string") {
        message = errBody.message;
      }
    } catch {
      // mantiene el mensaje por defecto
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export async function apiOpenPdfInNewTab(path: string): Promise<void> {
  const { accessToken } = getStoredTokens();
  const activeBusinessId = getActiveBusinessId();
  const makeHeaders = (token: string | null): Record<string, string> => ({
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(activeBusinessId ? { "X-Business-Id": activeBusinessId } : {}),
  });
  let response = await fetch(`${API_BASE}${path}`, {
    headers: makeHeaders(accessToken),
  });

  if (response.status === 401) {
    const refreshed = await tryRefreshAccessToken();
    if (refreshed) {
      response = await fetch(`${API_BASE}${path}`, {
        headers: makeHeaders(refreshed),
      });
    }
  }

  if (!response.ok) {
    throw new ApiError(`No se pudo generar el PDF (HTTP ${response.status})`, response.status);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener,noreferrer");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
