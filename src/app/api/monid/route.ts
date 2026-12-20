import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getMonidApiKey,
  isMonidEnvConfigured,
  monidFetch,
  sanitizeMonidError,
} from "@/lib/monid";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const providerSchema = z.string().trim().regex(/^[A-Za-z0-9_.-]{1,60}$/);
const endpointSchema = z.string().trim().regex(/^\/[A-Za-z0-9_./:@~%-]{1,300}$/);

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("balance") }),
  z.object({
    action: z.literal("discover"),
    query: z.string().trim().min(1).max(1000),
    limit: z.number().int().min(1).max(40).optional(),
    minScore: z.number().min(0).max(1).optional(),
  }),
  z.object({ action: z.literal("inspect"), provider: providerSchema, endpoint: endpointSchema }),
  z.object({
    action: z.literal("run"),
    provider: providerSchema,
    endpoint: endpointSchema,
    input: z.record(z.string(), z.unknown()).optional(),
  }),
  z.object({ action: z.literal("run_status"), runId: z.string().trim().regex(/^[A-Za-z0-9_-]{6,80}$/) }),
]);

function errorMessage(data: Record<string, unknown>, status: number): string {
  const msg = typeof data.message === "string" ? data.message : "";
  if (status === 401) return "Monid rechazó la API key (401). Revisa que sea correcta.";
  if (status === 402) return "Saldo insuficiente en Monid (402). Recarga tu wallet en app.monid.ai.";
  if (status === 503) return "La wallet de Monid no está activa (503).";
  return msg || `Monid respondió HTTP ${status}.`;
}

export async function POST(req: NextRequest) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Solicitud inválida." }, { status: 400 });
  }

  const headerKey = req.headers.get("x-monid-key");
  const apiKey = getMonidApiKey(headerKey);
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "Falta la API key de Monid. Guárdala en esta página o define MONID_API_KEY.", needsKey: true },
      { status: 401 }
    );
  }
  const keySource = headerKey?.trim() ? "browser" : isMonidEnvConfigured() ? "env" : "none";

  try {
    const p = parsed.data;
    switch (p.action) {
      case "balance": {
        const { status, data } = await monidFetch("/v1/wallet/balance", apiKey);
        if (status >= 400) {
          return NextResponse.json({ ok: false, error: errorMessage(data, status) }, { status });
        }
        return NextResponse.json({ ok: true, keySource, balance: data.balance, held: data.held });
      }
      case "discover": {
        const { status, data } = await monidFetch("/v1/discover", apiKey, {
          method: "POST",
          body: { query: p.query, limit: p.limit ?? 12, ...(p.minScore !== undefined ? { minScore: p.minScore } : {}) },
        });
        if (status >= 400) {
          return NextResponse.json({ ok: false, error: errorMessage(data, status) }, { status });
        }
        return NextResponse.json({ ok: true, results: data.results ?? [], count: data.count ?? 0 });
      }
      case "inspect": {
        const { status, data } = await monidFetch("/v1/inspect", apiKey, {
          method: "POST",
          body: { provider: p.provider, endpoint: p.endpoint },
        });
        if (status >= 400) {
          return NextResponse.json({ ok: false, error: errorMessage(data, status) }, { status });
        }
        return NextResponse.json({ ok: true, details: data });
      }
      case "run": {
        const { status, data } = await monidFetch("/v1/run", apiKey, {
          method: "POST",
          body: { provider: p.provider, endpoint: p.endpoint, input: p.input ?? {} },
        });
        // 200 (sync) y 202 (async) traen runId; los demás son errores.
        if (!data.runId) {
          return NextResponse.json({ ok: false, error: errorMessage(data, status) }, { status: status >= 400 ? status : 502 });
        }
        return NextResponse.json({ ok: true, run: data });
      }
      case "run_status": {
        const { status, data } = await monidFetch(`/v1/runs/${encodeURIComponent(p.runId)}`, apiKey);
        if (status >= 400) {
          return NextResponse.json({ ok: false, error: errorMessage(data, status) }, { status });
        }
        return NextResponse.json({ ok: true, run: data });
      }
    }
  } catch (err) {
    return NextResponse.json({ ok: false, error: sanitizeMonidError(err) }, { status: 502 });
  }
}
