import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { listActiveComposioAccounts, sanitizeComposioError } from "@/lib/composio";
import { fetchCalendarEvents, fetchGmailPage } from "@/lib/composio-google";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Lectura (solo lectura) de Gmail y Google Calendar vía Composio.
 * SEGURIDAD: la clave se exige en el header x-composio-key (la guardada en el navegador del usuario).
 * No se usa COMPOSIO_API_KEY del servidor: esta ruta no tiene sesión y devolvería correos privados a cualquiera.
 */
const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("gmail_inbox"),
    size: z.number().int().min(1).max(10).optional(),
    pageToken: z.string().max(500).optional(),
    account: z.string().max(120).optional(),
  }),
  z.object({ action: z.literal("gmail_accounts") }),
  z.object({
    action: z.literal("calendar_events"),
    daysAhead: z.number().int().min(1).max(60).optional(),
    daysBack: z.number().int().min(0).max(7).optional(),
  }),
]);

export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Solicitud inválida." }, { status: 400 });
  }
  const apiKey = req.headers.get("x-composio-key")?.trim() || "";
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, needsKey: true, error: "Falta la API key de Composio (guárdala en Ajustes → Integraciones)." },
      { status: 401 }
    );
  }
  try {
    const p = parsed.data;
    if (p.action === "gmail_accounts") {
      return NextResponse.json({ ok: true, accounts: await listActiveComposioAccounts(apiKey, "gmail") });
    }
    if (p.action === "gmail_inbox") {
      const page = await fetchGmailPage(apiKey, { size: p.size, pageToken: p.pageToken, account: p.account });
      return NextResponse.json({ ok: true, ...page });
    }
    const now = Date.now();
    const events = await fetchCalendarEvents(
      apiKey,
      new Date(now - (p.daysBack ?? 0) * 86_400_000),
      new Date(now + (p.daysAhead ?? 7) * 86_400_000)
    );
    return NextResponse.json({ ok: true, events });
  } catch (err) {
    return NextResponse.json({ ok: false, error: sanitizeComposioError(err) }, { status: 502 });
  }
}
