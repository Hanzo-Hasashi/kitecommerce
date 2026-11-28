export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const BASE = `${API_URL}/api/v1`;
const TOKEN_KEY = "kite_token";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function getToken(): string | null {
  return typeof window === "undefined" ? null : window.localStorage.getItem(TOKEN_KEY);
}
export function setToken(t: string | null): void {
  if (t) window.localStorage.setItem(TOKEN_KEY, t); else window.localStorage.removeItem(TOKEN_KEY);
}

function detailToMessage(d: unknown): string {
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((e) => (e?.msg ? `${(e.loc || []).slice(1).join(".")}: ${e.msg}` : String(e))).join("; ");
  return "Something went wrong";
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; form?: FormData; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token && opts.auth !== false) headers.Authorization = `Bearer ${token}`;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method: opts.method || (opts.body !== undefined || opts.form ? "POST" : "GET"), headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Check your connection and try again.");
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, detailToMessage(data?.detail));
  return data as T;
}

/** Server-side convenience fetch for public pages that can use a null fallback. */
export async function serverGet<T>(path: string): Promise<T | null> {
  const result = await serverGetState<T>(path);
  return result.status === "ok" ? result.data : null;
}

export type ServerGetState<T> =
  | { status: "ok"; data: T }
  | { status: "not_found" }
  | { status: "unavailable" }
  | { status: "error"; statusCode: number };

export async function serverGetState<T>(path: string): Promise<ServerGetState<T>> {
  let res: Response;
  try {
    res = await fetch(BASE + path, { cache: "no-store" });
  } catch {
    return { status: "unavailable" };
  }
  if (res.status === 404) return { status: "not_found" };
  if (!res.ok) return { status: "error", statusCode: res.status };
  return { status: "ok", data: await res.json() as T };
}

export function mediaUrl(key: string): string { return `${API_URL}/media/${key}`; }

export async function download(path: string, filename: string): Promise<void> {
  const res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${getToken() ?? ""}` } });
  if (!res.ok) throw new ApiError(res.status, "Export failed");
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export type Variant = { id: number; storage_gb: number | null; ram_gb: number | null; colour: string; condition: string; price: string | null; availability?: "available_to_source" | "reconfirmation_required"; currency: string };
export type Product = {
  id: number; category_id: number; category_name?: string; category_slug?: string; slug: string; name: string; brand: string; model: string; description: string; specs: Record<string, string>;
  price_from: string | null; currency: string; images: { key: string; alt: string; main: boolean }[]; variants: Variant[]; sourcing_note: string;
};
export type User = { id: number; email: string; full_name: string; phone: string | null; role: string; permissions: string[]; email_verified: boolean };
