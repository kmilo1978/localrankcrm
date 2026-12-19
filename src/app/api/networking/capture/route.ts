import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { capturePublicLeadToSupabase } from "@/lib/networking-server";

export const dynamic = "force-dynamic";

const captureSchema = z.object({
  cardSlug: z.string().trim().min(1).max(80),
  qrCode: z.string().trim().max(80).optional(),
  nfcCode: z.string().trim().max(80).optional(),
  source: z.enum(["qr", "nfc", "direct"]).default("direct"),
  name: z.string().trim().min(2, "Escribe tu nombre").max(120),
  company: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().email("Correo no válido").optional().or(z.literal("")),
  website: z.string().trim().max(200).optional(),
  interest: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(500).optional(),
  consentGiven: z.literal(true, {
    errorMap: () => ({ message: "Debes aceptar la autorización de datos para enviar tus datos." }),
  }),
});

export async function POST(req: NextRequest) {
  const raw = await req.json().catch(() => null);
  const parsed = captureSchema.safeParse(raw);

  if (!parsed.success) {
    const first = parsed.error.issues[0]?.message || "Datos inválidos";
    return NextResponse.json({ ok: false, error: first }, { status: 400 });
  }

  if (!parsed.data.phone && !parsed.data.email) {
    return NextResponse.json(
      { ok: false, error: "Ingresa tu WhatsApp/teléfono o tu correo." },
      { status: 400 }
    );
  }

  try {
    const result = await capturePublicLeadToSupabase(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "No se pudo guardar el contacto.";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
