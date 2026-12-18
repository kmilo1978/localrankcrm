import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { newId } from "@/lib/db/ids";

export const dynamic = "force-dynamic";

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

const webhookSchema = z.object({
  event: z.enum(["message.received", "lead.created", "handoff.requested", "conversation.resolved"]),
  contact: z
    .object({
      name: z.string().trim().min(1).max(160),
      phone: z.string().trim().max(80).optional(),
      email: z.string().trim().max(160).optional(),
      company: z.string().trim().max(160).optional(),
    })
    .optional(),
  channel: z.string().trim().max(40).optional(),
  message: z.string().trim().max(4000).optional(),
  reason: z.string().trim().max(500).optional(),
  agent_name: z.string().trim().max(120).optional(),
});

export async function GET() {
  return NextResponse.json({
    ok: true,
    webhook: "lety.ai",
    secretConfigured: Boolean(process.env.LETY_WEBHOOK_SECRET?.trim()),
    organizationConfigured: Boolean(process.env.LETY_ORGANIZATION_ID?.trim()),
    supportedEvents: ["message.received", "lead.created", "handoff.requested", "conversation.resolved"],
  });
}

export async function POST(req: NextRequest) {
  const expectedSecret = process.env.LETY_WEBHOOK_SECRET?.trim();
  if (!expectedSecret) {
    return NextResponse.json(
      { ok: false, error: "LETY_WEBHOOK_SECRET no configurado en .env." },
      { status: 503 }
    );
  }

  const provided =
    req.headers.get("x-lety-secret")?.trim() ||
    req.nextUrl.searchParams.get("secret")?.trim() ||
    "";
  if (!provided || !safeEqual(provided, expectedSecret)) {
    return NextResponse.json({ ok: false, error: "Secret de webhook inválido." }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = webhookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
  }

  const orgId =
    req.headers.get("x-organization-id")?.trim() ||
    process.env.LETY_ORGANIZATION_ID?.trim() ||
    "";

  let createdTaskId: string | null = null;
  let createdContactId: string | null = null;

  if (orgId) {
    const db = getDb();
    if (parsed.data.event === "lead.created" && parsed.data.contact) {
      createdContactId = newId("crmContact");
      await db.insert(schema.crmContact).values({
        id: createdContactId,
        organizationId: orgId,
        name: parsed.data.contact.name,
        phone: parsed.data.contact.phone || "",
        email: parsed.data.contact.email || "",
        company: parsed.data.contact.company || "",
        tags: ["Lety.ai"],
        notes: parsed.data.message
          ? [{ id: newId("crmNote"), text: `[Lety.ai] ${parsed.data.message}`, createdAt: new Date().toISOString() }]
          : [],
      });
    } else if (parsed.data.event === "handoff.requested") {
      createdTaskId = newId("crmTask");
      await db.insert(schema.crmTask).values({
        id: createdTaskId,
        organizationId: orgId,
        title: `Escalamiento Lety.ai: ${parsed.data.contact?.name || "Cliente"}`,
        description: `Agente: ${parsed.data.agent_name || "Lety.ai"}\nCanal: ${parsed.data.channel || "lety"}\nMotivo: ${parsed.data.reason || parsed.data.message || "Sin detalle"}`,
        priority: "high",
        status: "pending",
        relatedTo: parsed.data.contact?.name || "",
        category: "Soporte",
        tags: ["Lety.ai"],
        done: false,
      });
    }
  }

  return NextResponse.json({
    ok: true,
    received: true,
    event: parsed.data.event,
    persistedToDb: Boolean(orgId),
    createdContactId,
    createdTaskId,
    timestamp: new Date().toISOString(),
  });
}
