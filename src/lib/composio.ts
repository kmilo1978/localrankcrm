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

type McpEnvelope = { successful?: boolean; data?: unknown; error?: string | null };

/** Llama una meta-herramienta de Composio Connect (MCP) y devuelve el JSON interno ya parseado. */
export async function callComposioMcpTool(
  apiKey: string,
  name: string,
  args: Record<string, unknown>
): Promise<McpEnvelope> {
  const res = await fetch(COMPOSIO_MCP_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "x-consumer-api-key": apiKey,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now() % 100000,
      method: "tools/call",
      params: { name, arguments: args },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(55_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Composio MCP HTTP ${res.status}: ${body.slice(0, 160)}`);
  }
  const raw = await res.text();
  const dataLine = raw
    .split(/\r?\n/)
    .filter((l) => l.startsWith("data:"))
    .map((l) => l.slice(5).trim())
    .pop();
  const rpc = JSON.parse(dataLine || raw.trim()) as {
    result?: { isError?: boolean; content?: Array<{ text?: string }> };
    error?: { message?: string };
  };
  if (rpc.error?.message) throw new Error(rpc.error.message);
  const text = rpc.result?.content?.[0]?.text || "";
  let inner: McpEnvelope;
  try {
    inner = JSON.parse(text) as McpEnvelope;
  } catch {
    throw new Error(text.slice(0, 200) || "Respuesta vacía de Composio.");
  }
  if (rpc.result?.isError || inner.successful === false) {
    throw new Error(explainComposioFailure(inner, text));
  }
  return inner;
}

/**
 * COMPOSIO_MULTI_EXECUTE_TOOL responde "1 out of 1 tools failed" en el nivel externo y deja el
 * motivo real dentro de data.results[].error. Lo extraemos para mostrar algo accionable.
 */
export function explainComposioFailure(inner: McpEnvelope, rawText = ""): string {
  const results = (inner.data as { results?: Array<{ error?: string | null; response?: { error?: string | null } }> } | undefined)
    ?.results;
  const detail = Array.isArray(results)
    ? results.map((r) => r?.error || r?.response?.error).filter((e): e is string => typeof e === "string" && e.length > 0)[0]
    : undefined;
  return String(detail || inner.error || rawText).slice(0, 200);
}

/** Errores que suelen ser momentáneos (límite de cuota, red, 5xx) y vale la pena reintentar una vez. */
export function isTransientComposioError(message: string): boolean {
  return /rate.?limit|quota|too many|429|50[0-4]|timeout|timed out|temporar|unavailable|ECONN|fetch failed|network|abort/i.test(message);
}

export type ComposioToolkitConnection = {
  toolkit: string;
  status: string;
  accounts: Array<{ id: string; status: string; email?: string }>;
  redirectUrl?: string;
};

type ManageResults = Record<
  string,
  {
    status?: string;
    redirect_url?: string;
    accounts?: Array<{ id?: string; status?: string; user_info?: { email?: string } }>;
  }
>;

function parseConnections(inner: McpEnvelope): ComposioToolkitConnection[] {
  const results = ((inner.data as { results?: ManageResults } | undefined)?.results || {}) as ManageResults;
  return Object.entries(results).map(([toolkit, r]) => ({
    toolkit,
    status: String(r.status || "unknown"),
    redirectUrl: r.redirect_url,
    accounts: (r.accounts || [])
      .filter((a) => a.id)
      .map((a) => ({
        id: String(a.id),
        status: String(a.status || "unknown"),
        email: a.user_info?.email,
      })),
  }));
}

/** Cuentas ACTIVAS de una app (p. ej. varios Gmail conectados). Vacío si no hay o falla la consulta. */
export async function listActiveComposioAccounts(
  apiKey: string,
  toolkit: string
): Promise<Array<{ id: string; email?: string }>> {
  if (!isComposioConsumerKey(apiKey)) return [];
  try {
    const conns = await listComposioMcpConnections(apiKey, [toolkit]);
    return conns
      .flatMap((c) => c.accounts)
      .filter((a) => a.status.toLowerCase() === "active")
      .map((a) => ({ id: a.id, email: a.email }));
  } catch {
    return [];
  }
}

/** "Multiple gmail accounts connected … - "gmail_a" - "gmail_b"" → ["gmail_a", "gmail_b"] */
export function parseMultipleAccountsError(message: string): string[] {
  if (!/multiple .*accounts? connected/i.test(message)) return [];
  return [...message.matchAll(/-\s*"([^"]+)"/g)].map((m) => m[1] as string);
}

/** Modo MCP: estado real de conexión (activa/pendiente) de cada app. */
export async function listComposioMcpConnections(
  apiKey: string,
  toolkits: string[]
): Promise<ComposioToolkitConnection[]> {
  if (toolkits.length === 0) return [];
  const inner = await callComposioMcpTool(apiKey, "COMPOSIO_MANAGE_CONNECTIONS", {
    toolkits: toolkits.map((name) => ({ name, action: "list" })),
  });
  return parseConnections(inner);
}

/**
 * Modo MCP Connect (clave ck_): pide a Composio el enlace de autorización
 * (COMPOSIO_MANAGE_CONNECTIONS, acción "add").
 */
export async function createComposioMcpConnectLink(
  apiKey: string,
  toolkitSlug: string
): Promise<string> {
  const inner = await callComposioMcpTool(apiKey, "COMPOSIO_MANAGE_CONNECTIONS", {
    toolkits: [{ name: toolkitSlug, action: "add" }],
  });
  const conn = parseConnections(inner).find((c) => c.toolkit === toolkitSlug) || parseConnections(inner)[0];
  if (!conn?.redirectUrl) {
    throw new Error(
      conn?.status === "active"
        ? `${toolkitSlug} ya está conectada.`
        : `Composio no devolvió un enlace de autorización para ${toolkitSlug}. Verifica que el nombre de la app sea correcto.`
    );
  }
  return conn.redirectUrl;
}

/** Modo MCP: elimina una cuenta conectada. */
export async function removeComposioMcpConnection(
  apiKey: string,
  toolkit: string,
  accountId: string
): Promise<void> {
  await callComposioMcpTool(apiKey, "COMPOSIO_MANAGE_CONNECTIONS", {
    toolkits: [{ name: toolkit, action: "remove", account_id: accountId }],
  });
}

export const RESPONSE_TOO_LARGE = "RESPONSE_TOO_LARGE";

/** Ejecuta una herramienta de Composio (MCP o API v3 según el tipo de clave). */
export async function executeComposioTool<T = unknown>(
  apiKey: string,
  toolSlug: string,
  args: Record<string, unknown>,
  account?: string
): Promise<T> {
  if (isComposioConsumerKey(apiKey)) {
    const inner = await callComposioMcpTool(apiKey, "COMPOSIO_MULTI_EXECUTE_TOOL", {
      sync_response_to_workbench: false,
      tools: [{ tool_slug: toolSlug, arguments: args, ...(account ? { account } : {}) }],
    });
    const first = (inner.data as { results?: Array<{ response?: McpEnvelope & { data_preview?: unknown } }> } | undefined)
      ?.results?.[0]?.response;
    if (!first || first.successful === false) {
      throw new Error(String(first?.error || "La herramienta no devolvió datos (¿app sin conectar?)."));
    }
    // Respuestas grandes: Composio las guarda en un archivo remoto y solo devuelve una vista previa
    if (first.data === undefined && first.data_preview !== undefined) throw new Error(RESPONSE_TOO_LARGE);
    return first.data as T;
  }
  const data = await composioFetch<McpEnvelope>(`/tools/execute/${encodeURIComponent(toolSlug)}`, apiKey, {
    method: "POST",
    body: JSON.stringify({
      user_id: getDefaultComposioUserId(),
      arguments: args,
      ...(account ? { connected_account_id: account } : {}),
    }),
  });
  if (data.successful === false) throw new Error(String(data.error || "Falló la herramienta."));
  return data.data as T;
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
