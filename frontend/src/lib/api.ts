const RAW_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, "");

const ACCESS_KEY = "animedix_access_token";
const REFRESH_KEY = "animedix_refresh_token";

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: unknown;

  constructor(message: string, status: number, code?: string, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(REFRESH_KEY);
}

export function setTokens(access: string | null, refresh?: string | null) {
  if (typeof window === "undefined") return;
  if (access) localStorage.setItem(ACCESS_KEY, access);
  else localStorage.removeItem(ACCESS_KEY);

  if (refresh !== undefined) {
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh);
    else localStorage.removeItem(REFRESH_KEY);
  }
}

export function clearTokens() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

export function unwrapList<T>(payload: T[] | { results?: T[] } | null | undefined): T[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.results)) return payload.results;
  return [];
}

function extractErrorMessage(data: unknown, fallback: string): { message: string; code?: string } {
  if (!data || typeof data !== "object") return { message: fallback };
  const obj = data as Record<string, unknown>;
  const code = typeof obj.code === "string" ? obj.code : undefined;

  if (obj.errors && typeof obj.errors === "object") {
    for (const [field, val] of Object.entries(obj.errors as Record<string, unknown>)) {
      const msg =
        typeof val === "string"
          ? val
          : Array.isArray(val) && typeof val[0] === "string"
          ? val[0]
          : null;
      if (msg) {
        return {
          message: field === "non_field_errors" ? msg : `${field}: ${msg}`,
          code,
        };
      }
    }
  }

  if (typeof obj.detail === "string") {
    return { message: obj.detail, code };
  }
  if (Array.isArray(obj.non_field_errors) && typeof obj.non_field_errors[0] === "string") {
    return { message: obj.non_field_errors[0], code };
  }

  for (const val of Object.values(obj)) {
    if (typeof val === "string") return { message: val, code };
    if (Array.isArray(val) && typeof val[0] === "string") return { message: val[0], code };
  }

  return { message: fallback, code };
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refresh = getRefreshToken();
  if (!refresh) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/token/refresh/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh }),
        });
        if (!res.ok) {
          clearTokens();
          return null;
        }
        const data = (await res.json()) as { access?: string; refresh?: string };
        if (data.access) {
          setTokens(data.access, data.refresh);
          return data.access;
        }
        return null;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

export interface ApiFetchOptions extends RequestInit {
  skipAuth?: boolean;
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const { skipAuth = false, headers: customHeaders, body, ...rest } = options;
  const url = path.startsWith("http")
    ? path
    : `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;

  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const headers = new Headers(customHeaders);
  if (!isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (!skipAuth) {
    const token = getAccessToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(url, { ...rest, headers, body });
  } catch {
    throw new ApiError(
      "Tidak dapat terhubung ke server backend. Pastikan server Django berjalan.",
      0,
      "network_error"
    );
  }

  // Automatic JWT refresh on 401
  if (
    res.status === 401 &&
    !skipAuth &&
    !path.includes("/api/auth/login/") &&
    !path.includes("/api/auth/token/refresh/")
  ) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      headers.set("Authorization", `Bearer ${newAccess}`);
      res = await fetch(url, { ...rest, headers, body });
    }
  }

  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const data = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const { message, code } = extractErrorMessage(
      data,
      `Permintaan gagal (${res.status})`
    );
    throw new ApiError(message, res.status, code, data);
  }

  return (data as T) ?? ({} as T);
}

