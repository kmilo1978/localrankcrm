/**
 * Cliente de servidor para la API REST de Monid (https://api.monid.ai).
 * La clave se envía como "Authorization: Bearer monid_live_...".
 */

export const MONID_API_BASE = "https://api.monid.ai";

export function getMonidApiKey(override?: string | null): string {
  const o = override?.trim();
  if (o) return o;
  return process.env.MONID_API_KEY?.trim() || "";
}

export function isMonidEnvConfigured(): boolean {
  return Boolean(process.env.MONID_API_KEY?.trim());
}

export function sanitizeMonidError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.replace(/monid_[a-z]+_[A-Za-z0-9_-]+/g, "[REDACTADO]").slice(0, 300);
}

export async function monidFetch(
  path: string,
  apiKey: string,
  init?: { method?: "GET" | "POST"; body?: unknown }
): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await fetch(`${MONID_API_BASE}${path}`, {
    method: init?.method || "GET",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(55_000),
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = { message: text.slice(0, 200) };
  }
  return { status: res.status, data };
}
