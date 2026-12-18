import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createComposioLink,
  deleteComposioConnectedAccount,
  getComposioApiKey,
  getDefaultComposioUserId,
  sanitizeComposioError,
} from "@/lib/composio";

export const dynamic = "force-dynamic";

const connectSchema = z.object({
  authConfigId: z.string().trim().min(1).max(160),
  callbackUrl: z.string().url().optional(),
  apiKey: z.string().trim().min(6).max(256).optional(),
});

export async function POST(req: NextRequest) {
  const raw = await req.json().catch(() => null);
  const parsed = connectSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Falta authConfigId válido para iniciar la conexión OAuth." },
      { status: 400 }
    );
  }

  const apiKey = getComposioApiKey(parsed.data.apiKey);
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "COMPOSIO_API_KEY no configurado en .env." },
      { status: 503 }
    );
  }

  try {
    const baseUrl = process.env.APP_BASE_URL || `${req.nextUrl.protocol}//${req.nextUrl.host}`;
    const callbackUrl = parsed.data.callbackUrl || `${baseUrl}/preview/settings/integrations`;
    const link = await createComposioLink(apiKey, {
      userId: getDefaultComposioUserId(),
      authConfigId: parsed.data.authConfigId,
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
      { status: 502 }
    );
  }
}

const deleteSchema = z.object({
  accountId: z.string().trim().min(1).max(160),
  apiKey: z.string().trim().min(6).max(256).optional(),
});

export async function DELETE(req: NextRequest) {
  const raw = await req.json().catch(() => null);
  const parsed = deleteSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Falta accountId." }, { status: 400 });
  }

  const apiKey = getComposioApiKey(parsed.data.apiKey);
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "COMPOSIO_API_KEY no configurado en .env." },
      { status: 503 }
    );
  }

  try {
    await deleteComposioConnectedAccount(apiKey, parsed.data.accountId);
    return NextResponse.json({ ok: true, deleted: parsed.data.accountId });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: sanitizeComposioError(err) },
      { status: 502 }
    );
  }
}
