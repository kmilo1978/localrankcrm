import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Proxy de SOLO LECTURA al catálogo público de Monid (sin API key):
 * estadísticas, categorías, proveedores, endpoints y rankings.
 * Lista blanca de rutas y parámetros; se cachea 10 minutos.
 */
const BASE = "https://api.monid.ai/public/v1";
const BOARDS = ["most-used-tools", "most-called-endpoints", "fastest-growing-endpoints", "new-endpoints"];
const PARAMS = ["limit", "cursor", "q", "category", "provider", "window"];

export async function GET(req: NextRequest) {
  const path = (req.nextUrl.searchParams.get("path") || "").replace(/^\/+/, "");
  const allowed =
    ["stats", "categories", "providers", "endpoints", "rankings"].includes(path) ||
    (path.startsWith("rankings/") && BOARDS.includes(path.slice("rankings/".length)));
  if (!allowed) {
    return NextResponse.json({ ok: false, error: "Ruta no permitida." }, { status: 400 });
  }

  const qs = new URLSearchParams();
  for (const key of PARAMS) {
    const v = req.nextUrl.searchParams.get(key);
    if (v && v.length <= 200) qs.set(key, v);
  }
  try {
    const res = await fetch(`${BASE}/${path}${qs.size ? `?${qs}` : ""}`, {
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(20_000),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: String(data.message || `Monid respondió HTTP ${res.status}`) },
        { status: res.status }
      );
    }
    return NextResponse.json({ ok: true, ...data }, { headers: { "Cache-Control": "public, max-age=300" } });
  } catch {
    return NextResponse.json({ ok: false, error: "No se pudo consultar el catálogo de Monid." }, { status: 502 });
  }
}
