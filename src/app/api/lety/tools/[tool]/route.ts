import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, eq, ilike, or } from "drizzle-orm";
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

function getProvidedToken(req: NextRequest): string {
  const headerToken = req.headers.get("x-lety-token")?.trim();
  if (headerToken) return headerToken;
  const auth = req.headers.get("authorization")?.trim() || "";
  if (auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return "";
}

function checkAuth(req: NextRequest): { ok: true; orgId: string } | { ok: false; response: NextResponse } {
  const expected = process.env.LETY_API_TOKEN?.trim();
  if (!expected) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          error: "LETY_API_TOKEN no configurado en el archivo .env del servidor.",
        },
        { status: 503 }
      ),
    };
  }
  const provided = getProvidedToken(req);
  if (!provided || !safeEqual(provided, expected)) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Token inválido o ausente (usa x-lety-token o Authorization: Bearer)." },
        { status: 401 }
      ),
    };
  }
  const orgId =
    req.headers.get("x-organization-id")?.trim() ||
    process.env.LETY_ORGANIZATION_ID?.trim() ||
    "";
  if (!orgId) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          error: "Falta organización: define LETY_ORGANIZATION_ID en .env o envía el header x-organization-id.",
        },
        { status: 400 }
      ),
    };
  }
  return { ok: true, orgId };
}

const searchSchema = z.object({
  query: z.string().trim().min(1).max(120),
  limit: z.number().int().min(1).max(25).optional(),
});

const createLeadSchema = z.object({
  name: z.string().trim().min(1).max(160),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().email().max(160).optional().or(z.literal("")),
  company: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(2000).optional(),
});

const handoffSchema = z.object({
  contact_name: z.string().trim().min(1).max(160),
  contact_phone: z.string().trim().max(80).optional(),
  channel: z.string().trim().max(40).optional(),
  reason: z.string().trim().min(1).max(500),
});

type Params = { params: Promise<{ tool: string }> };

export async function GET(req: NextRequest, ctx: Params) {
  const { tool } = await ctx.params;
  if (tool === "ping") {
    return NextResponse.json({
      ok: true,
      service: "localrank-crm",
      integration: "lety.ai",
      tool: "ping",
      tokenConfigured: Boolean(process.env.LETY_API_TOKEN?.trim()),
      organizationConfigured: Boolean(process.env.LETY_ORGANIZATION_ID?.trim()),
      timestamp: new Date().toISOString(),
    });
  }

  if (tool === "list_help_articles") {
    const auth = checkAuth(req);
    if (!auth.ok) return auth.response;
    const q = (req.nextUrl.searchParams.get("query") || "").trim();
    const db = getDb();
    const entries = await db
      .select({
        id: schema.kbEntry.id,
        kind: schema.kbEntry.kind,
        question: schema.kbEntry.question,
        answer: schema.kbEntry.answer,
        content: schema.kbEntry.content,
      })
      .from(schema.kbEntry)
      .where(
        q
          ? and(
              eq(schema.kbEntry.organizationId, auth.orgId),
              or(
                ilike(schema.kbEntry.question, `%${q}%`),
                ilike(schema.kbEntry.answer, `%${q}%`),
                ilike(schema.kbEntry.content, `%${q}%`)
              )
            )
          : eq(schema.kbEntry.organizationId, auth.orgId)
      )
      .limit(20);

    return NextResponse.json({ ok: true, count: entries.length, articles: entries });
  }

  return NextResponse.json(
    { ok: false, error: `Herramienta GET desconocida: ${tool}` },
    { status: 404 }
  );
}

export async function POST(req: NextRequest, ctx: Params) {
  const { tool } = await ctx.params;
  if (tool === "ping") {
    return GET(req, ctx);
  }

  const auth = checkAuth(req);
  if (!auth.ok) return auth.response;

  const rawBody = await req.json().catch(() => null);
  const db = getDb();

  if (tool === "search_contacts") {
    const parsed = searchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
    }
    const q = `%${parsed.data.query}%`;
    const rows = await db
      .select({
        id: schema.crmContact.id,
        name: schema.crmContact.name,
        phone: schema.crmContact.phone,
        email: schema.crmContact.email,
        company: schema.crmContact.company,
      })
      .from(schema.crmContact)
      .where(
        and(
          eq(schema.crmContact.organizationId, auth.orgId),
          or(
            ilike(schema.crmContact.name, q),
            ilike(schema.crmContact.phone, q),
            ilike(schema.crmContact.email, q)
          )
        )
      )
      .limit(parsed.data.limit ?? 10);

    return NextResponse.json({ ok: true, count: rows.length, contacts: rows });
  }

  if (tool === "create_lead") {
    const parsed = createLeadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
    }
    const id = newId("crmContact");
    const now = new Date();
    const notes = parsed.data.notes
      ? [{ id: newId("crmNote"), text: `[Lety.ai] ${parsed.data.notes}`, createdAt: now.toISOString() }]
      : [];

    const [created] = await db
      .insert(schema.crmContact)
      .values({
        id,
        organizationId: auth.orgId,
        name: parsed.data.name,
        phone: parsed.data.phone || "",
        email: parsed.data.email || "",
        company: parsed.data.company || "",
        tags: ["Lety.ai"],
        notes,
        createdAt: now,
        updatedAt: now,
      })
      .returning({
        id: schema.crmContact.id,
        name: schema.crmContact.name,
        phone: schema.crmContact.phone,
        email: schema.crmContact.email,
        company: schema.crmContact.company,
      });

    return NextResponse.json({ ok: true, lead: created }, { status: 201 });
  }

  if (tool === "handoff_to_human") {
    const parsed = handoffSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
    }
    const id = newId("crmTask");
    const [task] = await db
      .insert(schema.crmTask)
      .values({
        id,
        organizationId: auth.orgId,
        title: `Escalamiento Lety.ai: ${parsed.data.contact_name}`,
        description: `Canal: ${parsed.data.channel || "lety"}\nContacto: ${parsed.data.contact_phone || "N/A"}\nMotivo: ${parsed.data.reason}`,
        priority: "high",
        status: "pending",
        relatedTo: parsed.data.contact_name,
        category: "Soporte",
        tags: ["Lety.ai", "Escalamiento"],
        done: false,
      })
      .returning({ id: schema.crmTask.id, title: schema.crmTask.title, status: schema.crmTask.status });

    return NextResponse.json({ ok: true, escalated: true, task }, { status: 201 });
  }

  return NextResponse.json(
    { ok: false, error: `Herramienta POST desconocida: ${tool}` },
    { status: 404 }
  );
}
