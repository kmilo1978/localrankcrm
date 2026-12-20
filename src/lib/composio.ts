/**
 * Cliente real para la API REST oficial v3 de Composio (https://backend.composio.dev/api/v3).
 * No requiere @composio/core (evita el conflicto de zod v4 con Next.js/zod v3).
 */

const COMPOSIO_API_BASE = "https://backend.composio.dev/api/v3";
const COMPOSIO_MCP_URL = "https://connect.composio.dev/mcp";

export function isComposioConsumerKey(apiKey: string): boolean {
  return apiKey.trim().startsWith("ck_");
}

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
  return raw.replace(/(comp_[a-zA-Z0-9_-]+|ak_[a-zA-Z0-9_-]+|ck_[a-zA-Z0-9_-]+)/g, "[REDACTADO]").slice(0, 260);
}

/**
 * Valida una clave consumer/connect de Composio (prefijo ck_)
 * contra el servidor MCP oficial https://connect.composio.dev/mcp.
 */
export async function verifyComposioMcpKey(apiKey: string): Promise<{
  ok: true;
  serverName: string;
  serverVersion?: string;
  mcpUrl: string;
}> {
  const res = await fetch(COMPOSIO_MCP_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "x-consumer-api-key": apiKey,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "localrank-crm", version: "2.0.0" },
      },
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Composio MCP HTTP ${res.status}: ${body.slice(0, 200)}`);
  }

  const rawText = await res.text().catch(() => "");
  let serverName = "Composio Connect MCP";
  let serverVersion: string | undefined;

  const jsonLine = rawText
    .split(/\r?\n/)
    .find((l) => l.startsWith("data:"))
    ?.slice(5)
    .trim() || rawText.trim();

  try {
    const parsed = JSON.parse(jsonLine) as {
      result?: { serverInfo?: { name?: string; version?: string } };
      error?: { message?: string };
    };
    if (parsed.error?.message) {
      throw new Error(parsed.error.message);
    }
    if (parsed.result?.serverInfo?.name) serverName = parsed.result.serverInfo.name;
    if (parsed.result?.serverInfo?.version) serverVersion = parsed.result.serverInfo.version;
  } catch (err) {
    if (err instanceof Error && err.message && !err.message.includes("JSON")) {
      throw err;
    }
  }

  return { ok: true, serverName, serverVersion, mcpUrl: COMPOSIO_MCP_URL };
}

export type ComposioMcpTool = {
  name: string;
  description: string;
};

/**
 * Consulta la lista real de herramientas MCP disponibles en Composio Connect (clave ck_).
 */
export async function listComposioMcpTools(apiKey: string): Promise<ComposioMcpTool[]> {
  const res = await fetch(COMPOSIO_MCP_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "x-consumer-api-key": apiKey,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
      params: {},
    }),
    cache: "no-store",
  });

  if (!res.ok) return [];

  const rawText = await res.text().catch(() => "");
  const jsonLine =
    rawText
      .split(/\r?\n/)
      .find((l) => l.startsWith("data:"))
      ?.slice(5)
      .trim() || rawText.trim();

  try {
    const parsed = JSON.parse(jsonLine) as {
      result?: { tools?: Array<{ name?: string; description?: string }> };
    };
    return (parsed.result?.tools || [])
      .filter((t) => Boolean(t.name))
      .slice(0, 60)
      .map((t) => ({
        name: String(t.name),
        description: String(t.description || "").slice(0, 140),
      }));
  } catch {
    return [];
  }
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

/**
 * Crea una auth config con OAuth administrado por Composio (sin credenciales propias)
 * para un toolkit (gmail, googlecalendar, ...). Permite conectar "automáticamente"
 * sin tener que crear la configuración a mano en app.composio.dev.
 */
export async function createComposioManagedAuthConfig(
  apiKey: string,
  toolkitSlug: string
): Promise<ComposioAuthConfig> {
  const data = await composioFetch<{
    toolkit?: { slug?: string };
    auth_config?: { id?: string; name?: string };
  }>(`/auth_configs`, apiKey, {
    method: "POST",
    body: JSON.stringify({
      toolkit: { slug: toolkitSlug },
      auth_config: { type: "use_composio_managed_auth", name: `LocalRank ${toolkitSlug}` },
    }),
  });

  const id = data.auth_config?.id;
  if (!id) throw new Error("Composio no devolvió el id de la configuración de autenticación.");
  return {
    id: String(id),
    name: data.auth_config?.name || toolkitSlug,
    toolkit: data.toolkit?.slug || toolkitSlug,
  };
}

/** Devuelve la auth config del toolkit; si no existe, la crea con auth administrada. */
export async function findOrCreateComposioAuthConfig(
  apiKey: string,
  toolkitSlug: string
): Promise<ComposioAuthConfig> {
  const slug = toolkitSlug.trim().toLowerCase();
  const existing = (await listComposioAuthConfigs(apiKey)).find(
    (c) => c.toolkit.toLowerCase() === slug
  );
  if (existing) return existing;
  return createComposioManagedAuthConfig(apiKey, slug);
}

/**
 * Modo MCP Connect (clave ck_): pide a Composio el enlace de autorización
 * con la meta-herramienta COMPOSIO_MANAGE_CONNECTIONS.
 */
export async function createComposioMcpConnectLink(
  apiKey: string,
  toolkitSlug: string
): Promise<string> {
  const res = await fetch(COMPOSIO_MCP_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "x-consumer-api-key": apiKey,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "COMPOSIO_MANAGE_CONNECTIONS",
        arguments: { toolkits: [toolkitSlug] },
      },
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Composio MCP HTTP ${res.status}: ${body.slice(0, 160)}`);
  }
  const raw = await res.text().catch(() => "");
  const urls = raw.replace(/\\\//g, "/").match(/https:\/\/[^\s"'\\<>)]+/g) || [];
  const link = urls.find((u) => /composio\.dev/.test(u) && !/\/mcp$/.test(u) && /connect|link|auth|oauth/i.test(u))
    || urls.find((u) => !/\/mcp$/.test(u));
  if (!link) {
    throw new Error(`Composio no devolvió un enlace de autorización para ${toolkitSlug}.`);
  }
  return link;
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
