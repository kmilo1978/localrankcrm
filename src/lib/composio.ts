/**
 * Cliente real para la API REST oficial v3 de Composio (https://backend.composio.dev/api/v3).
 * No requiere @composio/core (evita el conflicto de zod v4 con Next.js/zod v3).
 */

const COMPOSIO_API_BASE = "https://backend.composio.dev/api/v3";

export function getComposioApiKey(overrideKey?: string): string {
  const cleanOverride = overrideKey?.trim();
  if (cleanOverride) return cleanOverride;
  return process.env.COMPOSIO_API_KEY?.trim() || "";
}

export function getDefaultComposioUserId(): string {
  return process.env.COMPOSIO_USER_ID?.trim() || "localrank_owner";
}

export function isComposioEnvConfigured(): boolean {
  return Boolean(process.env.COMPOSIO_API_KEY?.trim());
}

export function sanitizeComposioError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.replace(/(comp_[a-zA-Z0-9_-]+|ak_[a-zA-Z0-9_-]+)/g, "[REDACTADO]").slice(0, 260);
}

async function composioFetch<T>(
  path: string,
  apiKey: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(`${COMPOSIO_API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Composio API HTTP ${res.status}: ${body.slice(0, 200)}`);
  }

  return (await res.json()) as T;
}

export type ComposioConnectedAccount = {
  id: string;
  toolkit: string;
  status: string;
};

export type ComposioAuthConfig = {
  id: string;
  name: string;
  toolkit: string;
};

export async function listComposioConnectedAccounts(
  apiKey: string,
  userId: string
): Promise<ComposioConnectedAccount[]> {
  const data = await composioFetch<{
    items?: Array<{ id?: string; status?: string; toolkit?: { slug?: string } }>;
  }>(`/connected_accounts?user_ids=${encodeURIComponent(userId)}`, apiKey);

  return (data.items || [])
    .filter((a) => Boolean(a.id))
    .map((a) => ({
      id: String(a.id),
      toolkit: a.toolkit?.slug || "app",
      status: String(a.status || "UNKNOWN"),
    }));
}

export async function listComposioAuthConfigs(
  apiKey: string
): Promise<ComposioAuthConfig[]> {
  const data = await composioFetch<{
    items?: Array<{ id?: string; name?: string; toolkit?: { slug?: string } }>;
  }>(`/auth_configs`, apiKey);

  return (data.items || [])
    .filter((c) => Boolean(c.id))
    .map((c) => ({
      id: String(c.id),
      name: c.name || c.toolkit?.slug || "config",
      toolkit: c.toolkit?.slug || "app",
    }));
}

export async function createComposioLink(
  apiKey: string,
  params: { authConfigId: string; userId: string; callbackUrl?: string }
): Promise<{ id: string; redirectUrl: string }> {
  const data = await composioFetch<{
    connected_account_id?: string;
    id?: string;
    redirect_url?: string;
  }>(`/connected_accounts/link`, apiKey, {
    method: "POST",
    body: JSON.stringify({
      auth_config_id: params.authConfigId,
      user_id: params.userId,
      ...(params.callbackUrl ? { callback_url: params.callbackUrl } : {}),
    }),
  });

  if (!data.redirect_url) {
    throw new Error("Composio no devolvió redirect_url para OAuth.");
  }

  return {
    id: String(data.connected_account_id || data.id || ""),
    redirectUrl: data.redirect_url,
  };
}

export async function deleteComposioConnectedAccount(
  apiKey: string,
  accountId: string
): Promise<void> {
  await composioFetch<unknown>(
    `/connected_accounts/${encodeURIComponent(accountId)}`,
    apiKey,
    { method: "DELETE" }
  );
}
