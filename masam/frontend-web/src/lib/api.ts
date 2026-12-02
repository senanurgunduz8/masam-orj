export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5080";
/** Tek dosyalık çevrimdışı sürüm: backend yerine kayıtlı örnek veriler kullanılır (src/static). */
export const STATIC_MODE = process.env.NEXT_PUBLIC_STATIC_DEMO === "1";
const TOKEN_KEY = "masam.token";

export function getToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function setToken(token: string | null) {
  try { token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ }
}

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  if (STATIC_MODE) {
    const { mockApi, MockApiError } = await import("@/static/mock-api");
    try { return (await mockApi(path, init)) as T; }
    catch (e) { if (e instanceof MockApiError) { if (e.status === 401) setToken(null); throw new ApiError(e.status, e.message); } throw e; }
  }
  const token = getToken();
  const res = await fetch(`${API_URL}/api/${path}`, {
    method: init?.method ?? (init?.body !== undefined ? "POST" : "GET"),
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  if (!res.ok) {
    let message = `İstek başarısız (${res.status})`;
    try { const j = await res.json(); message = j.title ?? message; } catch { /* empty body */ }
    if (res.status === 401) setToken(null);
    throw new ApiError(res.status, message);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const post = <T,>(path: string, body: unknown = {}) => api<T>(path, { method: "POST", body });
