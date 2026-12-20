import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createComposioLink,
  createComposioMcpConnectLink,
  deleteComposioConnectedAccount,
  removeComposioMcpConnection,
  findOrCreateComposioAuthConfig,
  getComposioApiKey,
  getDefaultComposioUserId,
  isComposioConsumerKey,
  sanitizeComposioError,
} from "@/lib/composio";

export const dynamic = "force-dynamic";

const connectSchema = z
  .object({
    authConfigId: z.string().trim().min(1).max(160).optional(),
    toolkit: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_-]{2,60}$/)
      .optional(),
    callbackUrl: z.string().url().optional(),
    apiKey: z.string().trim().min(6).max(256).optional(),
  })
  .refine((v) => Boolean(v.authConfigId || v.toolkit));

export async function POST(req: NextRequest) {
  const raw = await req.json().catch(() => null);
  const parsed = connectSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Falta la app (toolkit) o authConfigId para iniciar la conexión OAuth.",
      },
      { status: 400 },
    );
  }

  const apiKey = getComposioApiKey(parsed.data.apiKey || req.headers.get("x-composio-key") || undefined);
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "COMPOSIO_API_KEY no configurado en .env." },
      { status: 503 },
    );
  }

  try {
    const baseUrl =
      process.env.APP_BASE_URL ||
      `${req.nextUrl.protocol}//${req.nextUrl.host}`;
    const callbackUrl =
      parsed.data.callbackUrl || `${baseUrl}/preview/settings/integrations`;

    // Clave ck_ (MCP Connect): Composio entrega el enlace de autorización directamente.
    if (
      isComposioConsumerKey(apiKey) &&
      !parsed.data.authConfigId &&
      parsed.data.toolkit
    ) {
      const redirectUrl = await createComposioMcpConnectLink(
        apiKey,
        parsed.data.toolkit,
      );
      return NextResponse.json({
        ok: true,
        connectionRequestId: "",
        redirectUrl,
      });
    }

    // Clave de proyecto: usa la auth config indicada o la busca/crea (auth administrada por Composio).
    const authConfigId =
      parsed.data.authConfigId ||
      (
        await findOrCreateComposioAuthConfig(
          apiKey,
          parsed.data.toolkit as string,
        )
      ).id;
    const link = await createComposioLink(apiKey, {
      userId: getDefaultComposioUserId(),
      authConfigId,
      callbackUrl,
    });
    return NextResponse.json({
      ok: true,
      connectionRequestId: link.id,
      redirectUrl: link.redirectUrl,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: sanitizeComposioError(err) },
      { status: 502 },
    );
  }
}

const deleteSchema = z.object({
  accountId: z.string().trim().min(1).max(160),
  toolkit: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{2,60}$/).optional(),
  apiKey: z.string().trim().min(6).max(256).optional(),
});

export async function DELETE(req: NextRequest) {
  const raw = await req.json().catch(() => null);
  const parsed = deleteSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Falta accountId." },
      { status: 400 },
    );
  }

  const apiKey = getComposioApiKey(parsed.data.apiKey || req.headers.get("x-composio-key") || undefined);
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "COMPOSIO_API_KEY no configurado en .env." },
      { status: 503 },
    );
  }

  try {
    if (isComposioConsumerKey(apiKey)) {
      if (!parsed.data.toolkit) {
        return NextResponse.json({ ok: false, error: "Falta la app (toolkit) de la cuenta." }, { status: 400 });
      }
      await removeComposioMcpConnection(apiKey, parsed.data.toolkit, parsed.data.accountId);
    } else {
      await deleteComposioConnectedAccount(apiKey, parsed.data.accountId);
    }
    return NextResponse.json({ ok: true, deleted: parsed.data.accountId });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: sanitizeComposioError(err) },
      { status: 502 },
    );
  }
}
