import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getComposioApiKey,
  getDefaultComposioUserId,
  isComposioConsumerKey,
  isComposioEnvConfigured,
  listComposioAuthConfigs,
  listComposioConnectedAccounts,
  listComposioMcpTools,
  sanitizeComposioError,
  verifyComposioMcpKey,
} from "@/lib/composio";

export const dynamic = "force-dynamic";

async function inspectComposio(apiKeyOverride?: string) {
  const apiKey = getComposioApiKey(apiKeyOverride);
  const userId = getDefaultComposioUserId();

  if (!apiKey) {
    return {
      ok: true,
      sdkInstalled: true,
      envConfigured: false,
      connected: false,
      mode: "none" as const,
      userId,
      accounts: [] as { id: string; toolkit: string; status: string }[],
      authConfigs: [] as { id: string; name: string; toolkit: string }[],
      message: "Conector de Composio listo. Acepta claves ck_... (MCP Connect) y ak_... (API REST v3).",
    };
  }

  // Clave consumer/connect (prefijo ck_) → validar contra servidor MCP oficial y listar herramientas reales
  if (isComposioConsumerKey(apiKey)) {
    const [mcp, mcpTools] = await Promise.all([
      verifyComposioMcpKey(apiKey),
      listComposioMcpTools(apiKey),
    ]);
    return {
      ok: true,
      sdkInstalled: true,
      envConfigured: isComposioEnvConfigured(),
      connected: true,
      mode: "mcp" as const,
      mcpUrl: mcp.mcpUrl,
      serverName: mcp.serverName,
      mcpTools,
      userId,
      accounts: [] as { id: string; toolkit: string; status: string }[],
      authConfigs: [] as { id: string; name: string; toolkit: string }[],
      message: `Conectado al MCP oficial de Composio (${mcpTools.length} herramienta(s) disponible(s)).`,
    };
  }

  // Clave de proyecto desarrollador (ak_ / comp_) → validar contra API REST v3
  const [accounts, authConfigs] = await Promise.all([
    listComposioConnectedAccounts(apiKey, userId),
    listComposioAuthConfigs(apiKey),
  ]);

  return {
    ok: true,
    sdkInstalled: true,
    envConfigured: isComposioEnvConfigured(),
    connected: true,
    mode: "api_v3" as const,
    userId,
    accounts,
    authConfigs,
    message: `Conectado con Composio API v3 (${accounts.length} cuenta(s) vinculada(s), ${authConfigs.length} app(s) listas para OAuth).`,
  };
}

export async function GET() {
  try {
    const result = await inspectComposio();
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        sdkInstalled: true,
        envConfigured: isComposioEnvConfigured(),
        connected: false,
        error: sanitizeComposioError(err),
      },
      { status: 502 }
    );
  }
}

const validateSchema = z.object({
  apiKey: z.string().trim().min(6).max(256),
});

export async function POST(req: NextRequest) {
  const raw = await req.json().catch(() => null);
  const parsed = validateSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Ingresa una API key válida de Composio." },
      { status: 400 }
    );
  }

  try {
    const result = await inspectComposio(parsed.data.apiKey);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        sdkInstalled: true,
        envConfigured: isComposioEnvConfigured(),
        connected: false,
        error: `Composio rechazó la clave o falló la consulta: ${sanitizeComposioError(err)}`,
      },
      { status: 401 }
    );
  }
}
