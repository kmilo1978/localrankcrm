"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  ClipboardCopy,
  ExternalLink,
  Loader2,
  Search,
  TrendingUp,
} from "lucide-react";
import {
  CATEGORY_ES,
  catalogToSource,
  compactNumber,
  formatGrowth,
  formatPrice,
  thousands,
  RANKING_BOARDS,
  type CatalogEndpoint,
  type MonidSource,
  type RankingBoardId,
  type RankingRow,
} from "@/lib/monid-data";

type Category = {
  id: string;
  displayName: string;
  description?: string;
  endpointCount: number;
};
type PublicResponse<T> = T & { ok: boolean; error?: string };

async function publicGet<T>(
  path: string,
  params: Record<string, string | undefined> = {},
): Promise<PublicResponse<T>> {
  const qs = new URLSearchParams({ path });
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
  const res = await fetch(`/api/monid/public?${qs}`);
  return (await res.json()) as PublicResponse<T>;
}

// ───────────── Banner con las cifras reales del catálogo ─────────────

export function MonidStatsBanner() {
  const [stats, setStats] = useState<{
    endpointCount: number;
    providerCount: number;
  } | null>(null);

  useEffect(() => {
    void publicGet<{ endpointCount: number; providerCount: number }>("stats")
      .then((d) => d.ok && setStats(d))
      .catch(() => undefined);
  }, []);

  const fmt = thousands;
  return (
    <div className="rounded-xl border bg-gradient-to-r from-brand/10 via-card to-card p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-brand">
        Conectado a Monid
      </p>
      <p className="mt-1 text-lg font-bold sm:text-xl">
        {stats
          ? `Más de ${fmt(Math.floor(stats.endpointCount / 100) * 100)} fuentes de datos`
          : "Miles de fuentes de datos"}
        {stats ? ` de ${fmt(stats.providerCount)} proveedores` : ""}
      </p>
      <p className="text-xs text-muted-foreground">
        {stats ? `${fmt(stats.endpointCount)} herramientas activas hoy. ` : ""}
        Google Maps, LinkedIn, Instagram, TikTok, emails, SEO, reseñas, empleos,
        noticias y más, con una sola clave y pago por uso.
      </p>
    </div>
  );
}

// ───────────── Ranking ─────────────

export function MonidRankings({
  onPickSource,
  onSearchProvider,
}: {
  onPickSource: (src: MonidSource) => void;
  onSearchProvider: (provider: string) => void;
}) {
  const [board, setBoard] = useState<RankingBoardId>("most-used-tools");
  const [windowSel, setWindowSel] = useState<"7d" | "30d">("7d");
  const [category, setCategory] = useState("");
  const [categories, setCategories] = useState<{ id: string; name: string }[]>(
    [],
  );
  const [rows, setRows] = useState<RankingRow[]>([]);
  const [asOf, setAsOf] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const meta = RANKING_BOARDS.find((b) => b.id === board)!;

  useEffect(() => {
    void publicGet<{ categories: { id: string; name: string }[] }>("rankings")
      .then((d) => d.ok && setCategories(d.categories || []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    const win = meta.windows.includes(windowSel) ? windowSel : "7d";
    publicGet<{ items: RankingRow[]; asOf: string }>(`rankings/${board}`, {
      window: win,
      limit: "25",
      category: meta.kind === "endpoints" ? category || undefined : undefined,
    })
      .then((d) => {
        if (cancelled) return;
        if (!d.ok) setError(d.error || "No se pudo cargar el ranking.");
        else {
          setRows(d.items || []);
          setAsOf(d.asOf || "");
        }
      })
      .catch(() => !cancelled && setError("Error de red al cargar el ranking."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [board, windowSel, category, meta.kind, meta.windows]);

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <TrendingUp className="h-4 w-4 text-brand" />
            Ranking de Monid (Agent Hunt)
          </h2>
          <p className="text-[11px] text-muted-foreground">
            Lo que más usan los agentes{asOf ? ` · datos al ${asOf}` : ""}.{" "}
            <a
              href="https://monid.ai/rankings"
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand hover:underline"
            >
              Ver en monid.ai/rankings
            </a>
          </p>
        </div>
        {meta.windows.length > 1 && (
          <div className="flex overflow-hidden rounded-md border text-xs">
            {(["7d", "30d"] as const).map((w) => (
              <button
                key={w}
                onClick={() => setWindowSel(w)}
                className={`px-3 py-1.5 ${windowSel === w ? "bg-brand text-white" : "bg-background hover:bg-muted"}`}
              >
                {w === "7d" ? "7 días" : "30 días"}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {RANKING_BOARDS.map((b) => (
          <button
            key={b.id}
            onClick={() => setBoard(b.id)}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${board === b.id ? "border-brand bg-brand text-white" : "bg-background hover:bg-muted"}`}
          >
            {b.label}
          </button>
        ))}
      </div>

      {meta.kind === "endpoints" && categories.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setCategory("")}
            className={`rounded-full border px-2 py-0.5 text-[10px] ${category === "" ? "border-brand bg-brand/10 text-brand" : "bg-background hover:bg-muted"}`}
          >
            Todas
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategory(c.id)}
              className={`rounded-full border px-2 py-0.5 text-[10px] ${category === c.id ? "border-brand bg-brand/10 text-brand" : "bg-background hover:bg-muted"}`}
            >
              {CATEGORY_ES[c.id] || c.name}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p className="rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900">
          {error}
        </p>
      )}
      {loading && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Cargando ranking…
        </p>
      )}

      <ol className="grid grid-cols-[minmax(0,1fr)] gap-2 md:grid-cols-[repeat(2,minmax(0,1fr))]">
        {!loading &&
          rows.map((r) => {
            const isProvider = meta.kind === "providers";
            return (
              <li key={`${r.provider}${r.endpoint || ""}${r.rank}`}>
                <button
                  onClick={() =>
                    isProvider
                      ? onSearchProvider(r.provider)
                      : onPickSource({
                          provider: r.provider,
                          providerName: r.providerName,
                          endpoint: r.endpoint || "",
                          description: r.name,
                        })
                  }
                  className="flex w-full min-w-0 items-start gap-3 rounded-lg border bg-background p-3 text-left hover:bg-muted/40"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand/10 text-xs font-bold text-brand">
                    {r.rank}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {isProvider ? r.name : `${r.name}`}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {isProvider
                        ? r.blurb
                        : `${r.providerName || r.provider}${r.category ? ` · ${CATEGORY_ES[r.category] || r.category}` : ""}`}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-muted-foreground">
                      <span>{compactNumber(r.runs)} llamadas</span>
                      <span
                        className={
                          r.wow !== null && r.wow < 0
                            ? "text-red-600"
                            : "text-emerald-700"
                        }
                      >
                        {formatGrowth(r.wow)}
                      </span>
                      {isProvider && r.endpoints ? (
                        <span>{r.endpoints} fuentes</span>
                      ) : null}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
      </ol>
      <p className="text-[11px] text-muted-foreground">
        {meta.kind === "providers"
          ? "Toca una herramienta para ver todas sus fuentes."
          : "Toca una fuente para configurarla y ejecutarla."}
      </p>
    </div>
  );
}

// ───────────── Catálogo completo ─────────────

export function MonidCatalog({
  onPickSource,
  initialProvider,
}: {
  onPickSource: (src: MonidSource) => void;
  initialProvider?: string;
}) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState("");
  const [provider, setProvider] = useState(initialProvider || "");
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [items, setItems] = useState<CatalogEndpoint[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void publicGet<{ items: Category[] }>("categories")
      .then(
        (d) =>
          d.ok &&
          setCategories(
            (d.items || []).filter(
              (c) => (c as { kind?: string }).kind === "top",
            ),
          ),
      )
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (initialProvider) setProvider(initialProvider);
  }, [initialProvider]);

  const load = useCallback(
    async (append: boolean, cur?: string | null) => {
      setLoading(true);
      setError("");
      try {
        const d = await publicGet<{
          items: CatalogEndpoint[];
          cursor?: string | null;
          total?: number;
        }>("endpoints", {
          limit: "24",
          category: category || undefined,
          provider: provider || undefined,
          q: appliedQ || undefined,
          cursor: append ? cur || undefined : undefined,
        });
        if (!d.ok) {
          setError(d.error || "No se pudo cargar el catálogo.");
          return;
        }
        setItems((prev) =>
          append ? [...prev, ...(d.items || [])] : d.items || [],
        );
        setCursor(d.cursor || null);
        setTotal(typeof d.total === "number" ? d.total : null);
      } catch {
        setError("Error de red al cargar el catálogo.");
      } finally {
        setLoading(false);
      }
    },
    [category, provider, appliedQ],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      <div>
        <h2 className="text-sm font-semibold">Catálogo completo</h2>
        <p className="text-[11px] text-muted-foreground">
          Explora por categoría o busca por nombre. Ver el catálogo es gratis;
          solo se cobra al ejecutar una fuente.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setAppliedQ(q.trim());
        }}
        className="flex flex-wrap gap-2"
      >
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filtrar por nombre (ej: instagram, email, maps)…"
            className="w-full rounded-md border bg-background py-2 pl-9 pr-3 text-sm focus:border-brand focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white"
        >
          Filtrar
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        <button
          onClick={() => setCategory("")}
          className={`rounded-full border px-2.5 py-1 text-[11px] ${category === "" ? "border-brand bg-brand text-white" : "bg-background hover:bg-muted"}`}
        >
          Todas
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => setCategory(c.id)}
            className={`rounded-full border px-2.5 py-1 text-[11px] ${category === c.id ? "border-brand bg-brand text-white" : "bg-background hover:bg-muted"}`}
            title={c.description}
          >
            {CATEGORY_ES[c.id] || c.displayName} ·{" "}
            {thousands(c.endpointCount)}
          </button>
        ))}
      </div>

      {provider && (
        <p className="flex items-center gap-2 text-xs">
          <span className="rounded-full bg-brand/10 px-2 py-0.5 font-medium text-brand">
            Herramienta: {provider}
          </span>
          <button
            onClick={() => setProvider("")}
            className="text-muted-foreground underline"
          >
            Quitar filtro
          </button>
        </p>
      )}

      {error && (
        <p className="rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900">
          {error}
        </p>
      )}
      {total !== null && !error && (
        <p className="text-[11px] text-muted-foreground">
          {thousands(total)} fuente(s) encontradas
        </p>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-2 md:grid-cols-[repeat(2,minmax(0,1fr))]">
        {items.map((e) => (
          <button
            key={`${e.provider}${e.endpoint}`}
            onClick={() => onPickSource(catalogToSource(e))}
            className="min-w-0 rounded-lg border bg-background p-3 text-left hover:bg-muted/40"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  {e.displayName || e.endpoint.replace(/^\//, "")}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {e.providerDisplayName || e.provider}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                {formatPrice(e.price)}
              </span>
            </div>
            {e.displayDescription && (
              <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
                {e.displayDescription}
              </p>
            )}
          </button>
        ))}
      </div>

      {loading && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Cargando…
        </p>
      )}
      {!loading && cursor && (
        <button
          onClick={() => void load(true, cursor)}
          className="rounded-md border bg-background px-4 py-2 text-xs font-medium hover:bg-muted"
        >
          Cargar más
        </button>
      )}
    </div>
  );
}

// ───────────── Conectar a tu agente (SKILL.md) ─────────────

const SETUP_ITEMS: { label: string; value: string; hint: string }[] = [
  {
    label: "Skill (agente de chat)",
    value: "set up https://monid.ai/SKILL.md",
    hint: "Envíalo en el chat de tu agente (Claude, OpenClaw, etc.) y se configura solo.",
  },
  {
    label: "Servidor MCP",
    value: "https://mcp.monid.ai/v1",
    hint: "Para clientes que soportan MCP.",
  },
  {
    label: "CLI",
    value: "npm install -g @monid-ai/cli",
    hint: "Para usarlo desde la terminal.",
  },
  {
    label: "API REST",
    value: "https://api.monid.ai",
    hint: "Con tu clave: Authorization: Bearer monid_live_…",
  },
];

export function MonidSetup() {
  const [copied, setCopied] = useState("");

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      setTimeout(() => setCopied(""), 1800);
    } catch {
      /* el navegador bloqueó el portapapeles */
    }
  }

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      <div>
        <h2 className="text-sm font-semibold">Conectar Monid a tu agente</h2>
        <p className="text-[11px] text-muted-foreground">
          Usa las mismas fuentes desde tu propio agente de IA, terminal o
          aplicación.
        </p>
      </div>
      <ol className="space-y-3">
        {SETUP_ITEMS.map((it, i) => (
          <li key={it.label} className="space-y-1">
            <p className="flex items-center gap-2 text-xs font-medium">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-foreground text-[10px] text-background">
                {i + 1}
              </span>
              {it.label}
            </p>
            <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2">
              <code className="min-w-0 flex-1 break-all font-mono text-xs">
                {it.value}
              </code>
              <button
                onClick={() => void copy(it.value)}
                className="shrink-0 rounded border bg-background p-1.5 hover:bg-muted"
                aria-label={`Copiar ${it.label}`}
              >
                {copied === it.value ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <ClipboardCopy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">{it.hint}</p>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-3 text-xs">
        <a
          href="https://monid.ai/SKILL.md"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-brand hover:underline"
        >
          <ExternalLink className="h-3 w-3" />
          SKILL.md
        </a>
        <a
          href="https://monid.ai/docs"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-brand hover:underline"
        >
          <ExternalLink className="h-3 w-3" />
          Documentación
        </a>
        <a
          href="https://monid.ai/rankings"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-brand hover:underline"
        >
          <ExternalLink className="h-3 w-3" />
          Rankings
        </a>
        <a
          href="https://monid.ai/tools"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-brand hover:underline"
        >
          <ExternalLink className="h-3 w-3" />
          Todas las herramientas
        </a>
        <a
          href="https://app.monid.ai/access/api-keys"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-brand hover:underline"
        >
          <ExternalLink className="h-3 w-3" />
          Crear API key
        </a>
      </div>
    </div>
  );
}
