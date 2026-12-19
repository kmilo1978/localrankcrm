import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { requireSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const EXCLUDED_KEYS = new Set([
  "localrank_vault_items",
  "localrank_ai_providers",
  "ally-supports-cache",
  "localrank_cloud_synced_at",
]);

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function resolveSyncOrg(req: NextRequest): Promise<{ ok: true; orgId: string } | { ok: false; response: NextResponse }> {
  // 1. Sesión autenticada (prioridad en producción y multi-usuario)
  const session = await requireSession().catch(() => null);
  if (session?.organizationId) {
    return { ok: true, orgId: session.organizationId };
  }

  // 2. Clave secreta SYNC_SECRET opcional (para sincronización headless / despliegue sin login)
  const expectedSecret = process.env.SYNC_SECRET?.trim();
  const providedSecret = req.headers.get("x-sync-secret")?.trim() || "";
  const validSecret = Boolean(expectedSecret && providedSecret && safeEqual(providedSecret, expectedSecret));

  // 3. En producción, exigir SIEMPRE sesión o SYNC_SECRET válido
  if (process.env.NODE_ENV === "production" && !validSecret) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Inicia sesión o configura SYNC_SECRET para sincronizar en producción." },
        { status: 401 }
      ),
    };
  }

  const configuredOrg = process.env.SYNC_ORG_ID?.trim() || process.env.LETY_ORGANIZATION_ID?.trim();
  if (configuredOrg) {
    return { ok: true, orgId: configuredOrg };
  }

  const db = getDb();
  const orgs = await db
    .select({ id: schema.organization.id })
    .from(schema.organization)
    .orderBy(asc(schema.organization.createdAt))
    .limit(1);

  if (!orgs[0]) {
    return {
      ok: false,
      response: NextResponse.json({ ok: false, error: "No hay organización configurada en Supabase." }, { status: 404 }),
    };
  }

  return { ok: true, orgId: orgs[0].id };
}

export async function GET(req: NextRequest) {
  const auth = await resolveSyncOrg(req);
  if (!auth.ok) return auth.response;

  const metaOnly = req.nextUrl.searchParams.get("metaOnly") === "1";
  const db = getDb();

  const rows = await db
    .select({
      updatedAt: schema.crmSyncSnapshot.updatedAt,
      sizeBytes: schema.crmSyncSnapshot.sizeBytes,
      updatedBy: schema.crmSyncSnapshot.updatedBy,
      ...(metaOnly ? {} : { payload: schema.crmSyncSnapshot.payload }),
    })
    .from(schema.crmSyncSnapshot)
    .where(eq(schema.crmSyncSnapshot.organizationId, auth.orgId))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return NextResponse.json({
      ok: true,
      exists: false,
      updatedAt: null,
      sizeBytes: 0,
      updatedBy: null,
      ...(metaOnly ? {} : { payload: null }),
    });
  }

  return NextResponse.json({
    ok: true,
    exists: true,
    updatedAt: row.updatedAt.toISOString(),
    sizeBytes: row.sizeBytes,
    updatedBy: row.updatedBy,
    ...(metaOnly ? {} : { payload: (row as { payload?: unknown }).payload ?? {} }),
  });
}

const postSchema = z.object({
  payload: z.record(z.unknown()),
  updatedBy: z.string().trim().max(64).optional(),
});

export async function POST(req: NextRequest) {
  const auth = await resolveSyncOrg(req);
  if (!auth.ok) return auth.response;

  const raw = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Payload de sincronización inválido." }, { status: 400 });
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(parsed.data.payload)) {
    if (EXCLUDED_KEYS.has(key)) continue;
    if (
      key.startsWith("localrank_") ||
      key === "module_blur_config" ||
      key === "extension_leads" ||
      key === "pipeline_leads"
    ) {
      sanitized[key] = value;
    }
  }

  const serialized = JSON.stringify(sanitized);
  const sizeBytes = Buffer.byteLength(serialized, "utf8");
  const now = new Date();
  const updatedBy = parsed.data.updatedBy || "web";

  const db = getDb();
  await db
    .insert(schema.crmSyncSnapshot)
    .values({
      id: `sync_${auth.orgId}`,
      organizationId: auth.orgId,
      payload: sanitized,
      sizeBytes,
      updatedBy,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: schema.crmSyncSnapshot.organizationId,
      set: {
        payload: sanitized,
        sizeBytes,
        updatedBy,
        updatedAt: now,
      },
    });

  return NextResponse.json({
    ok: true,
    updatedAt: now.toISOString(),
    sizeBytes,
    keys: Object.keys(sanitized).length,
  });
}
