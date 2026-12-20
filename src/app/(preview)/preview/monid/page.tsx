"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Download,
  ExternalLink,
  Key,
  Loader2,
  Play,
  RefreshCw,
  Search,
  UserPlus,
  Wallet,
} from "lucide-react";
import {
  generateId,
  loadFromStorage,
  saveToStorage,
} from "@/lib/local-storage";
import { MonidCatalog, MonidRankings, MonidSetup, MonidStatsBanner } from "@/components/monid/monid-explorer";
import {
  buildInput,
  extractRows,
  flattenRow,
  formatMoney,
  formatPrice,
  initialValue,
  MONID_CATEGORIES,
  pickColumns,
  rowsToCsv,
  rowToContact,
  schemaToFields,
  type FormField,
  type MonidInputSpec,
  type MonidPrice,
  type MonidSource,
  type Row,
} from "@/lib/monid-data";

// La clave del navegador NO usa el prefijo "localrank_" para que no se sincronice a la nube.
const DEVICE_KEY = "monid_device_api_key";
const TERMINAL = ["COMPLETED", "FAILED", "BLOCKED", "STOPPED", "TIMED_OUT"];

type Details = {
  provider: string;
  providerName?: string;
  endpoint: string;
  description?: string;
  summary?: string;
  input?: MonidInputSpec;
  price?: MonidPrice;
  notes?: string[];
  docUrl?: string;
};

type RunInfo = {
  runId: string;
  status: string;
  reason?: string;
  output?: unknown;
  providerResponse?: { httpStatus?: number; error?: unknown };
  cost?: { value?: number; currency?: string };
  billing?: { actualCost?: { value?: number } };
  billedUnits?: number;
};

type ColdContactLite = {
  id: string;
  name: string;
  phone: string;
  website: string;
  [k: string]: unknown;
};

export default function MonidPage() {
  const [deviceKey, setDeviceKey] = useState("");
  const [keyReady, setKeyReady] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [showKeyPanel, setShowKeyPanel] = useState(false);
  const [balance, setBalance] = useState<{
    value?: number;
    currency?: string;
  } | null>(null);
  const [keySource, setKeySource] = useState<string>("");
  const [keyError, setKeyError] = useState("");

  const [tab, setTab] = useState<
    "buscar" | "ranking" | "catalogo" | "conectar"
  >("buscar");
  const [catalogProvider, setCatalogProvider] = useState("");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<MonidSource[] | null>(null);
  const [searchError, setSearchError] = useState("");

  const [selected, setSelected] = useState<MonidSource | null>(null);
  const [details, setDetails] = useState<Details | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [fields, setFields] = useState<FormField[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [useJson, setUseJson] = useState(false);
  const [jsonText, setJsonText] = useState("{}");
  const [confirming, setConfirming] = useState(false);

  const [running, setRunning] = useState(false);
  const [runInfo, setRunInfo] = useState<RunInfo | null>(null);
  const [runError, setRunError] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [toast, setToast] = useState("");

  const pollToken = useRef(0);
  const formRef = useRef<HTMLDivElement>(null);

  const call = useCallback(
    async (payload: Record<string, unknown>) => {
      const res = await fetch("/api/monid", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(deviceKey ? { "x-monid-key": deviceKey } : {}),
        },
        body: JSON.stringify(payload),
      });
      return (await res.json()) as Record<string, unknown> & {
        ok: boolean;
        error?: string;
        needsKey?: boolean;
      };
    },
    [deviceKey],
  );

  const loadBalance = useCallback(async () => {
    setKeyError("");
    try {
      const data = await call({ action: "balance" });
      if (data.ok) {
        setBalance(data.balance as { value?: number; currency?: string });
        setKeySource(String(data.keySource || ""));
      } else {
        setBalance(null);
        setKeySource("");
        setKeyError(String(data.error || ""));
        if (data.needsKey) setShowKeyPanel(true);
      }
    } catch {
      setKeyError("No se pudo consultar Monid.");
    }
  }, [call]);

  useEffect(() => {
    setDeviceKey(localStorage.getItem(DEVICE_KEY) || "");
    setKeyReady(true);
  }, []);

  useEffect(() => {
    if (keyReady) void loadBalance();
  }, [loadBalance, keyReady]);

  useEffect(
    () => () => {
      pollToken.current += 1;
    },
    [],
  );

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  }

  function saveKey() {
    const k = keyInput.trim();
    if (!k) return;
    localStorage.setItem(DEVICE_KEY, k);
    setDeviceKey(k);
    setKeyInput("");
    setShowKeyPanel(false);
    flash("Clave guardada solo en este navegador.");
  }

  function removeKey() {
    localStorage.removeItem(DEVICE_KEY);
    setDeviceKey("");
    setBalance(null);
    flash("Clave eliminada de este navegador.");
  }

  async function search(q: string) {
    const text = q.trim();
    if (!text) return;
    setQuery(text);
    setSearching(true);
    setSearchError("");
    try {
      const data = await call({
        action: "discover",
        query: text,
        limit: 16,
        minScore: 0.1,
      });
      if (!data.ok) {
        setSearchError(String(data.error || "No se pudo buscar."));
        setResults(null);
        if (data.needsKey) setShowKeyPanel(true);
      } else {
        setResults((data.results as MonidSource[]) || []);
      }
    } catch {
      setSearchError("Error de red al buscar en Monid.");
    } finally {
      setSearching(false);
    }
  }

  async function pickSource(src: MonidSource) {
    pollToken.current += 1;
    setRunning(false);
    setSelected(src);
    setDetails(null);
    setFields([]);
    setValues({});
    setRunInfo(null);
    setRunError("");
    setRows([]);
    setChecked(new Set());
    setConfirming(false);
    setUseJson(false);
    setLoadingDetails(true);
    setTimeout(
      () =>
        formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
      50,
    );
    try {
      const data = await call({
        action: "inspect",
        provider: src.provider,
        endpoint: src.endpoint,
      });
      if (!data.ok) {
        setRunError(String(data.error || "No se pudo leer la fuente."));
        return;
      }
      const d = data.details as Details;
      setDetails(d);
      const f = schemaToFields(d.input);
      setFields(f);
      setValues(Object.fromEntries(f.map((x) => [x.key, initialValue(x)])));
      if (f.length === 0) setUseJson(true);
    } catch {
      setRunError("Error de red al leer la fuente.");
    } finally {
      setLoadingDetails(false);
    }
  }

  function currentInput(): { input?: Record<string, unknown>; error?: string } {
    if (useJson) {
      try {
        const parsed = JSON.parse(jsonText || "{}");
        if (
          typeof parsed !== "object" ||
          parsed === null ||
          Array.isArray(parsed)
        ) {
          return { error: "El JSON debe ser un objeto." };
        }
        return { input: parsed as Record<string, unknown> };
      } catch {
        return { error: "El JSON no es válido." };
      }
    }
    const { input, missing, invalid } = buildInput(fields, values);
    if (missing.length)
      return { error: `Faltan campos obligatorios: ${missing.join(", ")}` };
    if (invalid.length)
      return { error: `Valores no válidos en: ${invalid.join(", ")}` };
    return { input };
  }

  function finishRun(run: RunInfo) {
    setRunInfo(run);
    const httpStatus = run.providerResponse?.httpStatus ?? 200;
    if (run.status !== "COMPLETED") {
      setRunError(
        run.status === "BLOCKED"
          ? `Bloqueada por un control de Monid${run.reason ? `: ${run.reason}` : ""}.`
          : `La ejecución terminó con estado ${run.status}${run.reason ? ` (${run.reason})` : ""}.`,
      );
      return;
    }
    if (httpStatus >= 400) {
      setRunError(
        httpStatus === 404
          ? "La fuente no encontró resultados para esa búsqueda (no se cobra)."
          : `El proveedor respondió con error ${httpStatus} (no se cobra). Revisa los parámetros.`,
      );
      return;
    }
    const extracted = extractRows(run.output);
    setRows(extracted);
    setChecked(new Set(extracted.map((_, i) => i)));
    if (extracted.length === 0)
      setRunError("La ejecución terminó pero no devolvió registros.");
  }

  async function execute() {
    if (!selected) return;
    const { input, error } = currentInput();
    if (error || !input) {
      setRunError(error || "Entrada inválida.");
      setConfirming(false);
      return;
    }
    setConfirming(false);
    setRunning(true);
    setRunError("");
    setRunInfo(null);
    setRows([]);
    setChecked(new Set());
    const token = ++pollToken.current;
    try {
      const data = await call({
        action: "run",
        provider: selected.provider,
        endpoint: selected.endpoint,
        input,
      });
      if (!data.ok) {
        setRunError(String(data.error || "No se pudo ejecutar."));
        setRunning(false);
        return;
      }
      let run = data.run as RunInfo;
      const deadline = Date.now() + 5 * 60_000;
      while (!TERMINAL.includes(run.status) && Date.now() < deadline) {
        setRunInfo(run);
        await new Promise((r) => setTimeout(r, 4000));
        if (token !== pollToken.current) return;
        const st = await call({ action: "run_status", runId: run.runId });
        if (!st.ok) {
          setRunError(String(st.error || "Error consultando la ejecución."));
          setRunning(false);
          return;
        }
        run = st.run as RunInfo;
      }
      if (!TERMINAL.includes(run.status)) {
        setRunInfo(run);
        setRunError(
          "La ejecución sigue en curso. Vuelve a intentarlo en un momento (ID: " +
            run.runId +
            ").",
        );
      } else {
        finishRun(run);
      }
      void loadBalance();
    } catch {
      setRunError("Error de red durante la ejecución.");
    } finally {
      if (token === pollToken.current) setRunning(false);
    }
  }

  const columns = useMemo(() => pickColumns(rows), [rows]);
  const flatRows = useMemo(() => rows.map(flattenRow), [rows]);

  function toggleRow(i: number) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }

  function exportCsv() {
    const subset = rows.filter((_, i) => checked.has(i));
    if (!subset.length) return;
    const blob = new Blob(["\uFEFF" + rowsToCsv(subset)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `monid-${selected?.provider || "datos"}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importToProspecting() {
    const subset = rows.filter((_, i) => checked.has(i));
    if (!subset.length) return;
    const existing = loadFromStorage<ColdContactLite[]>("cold_contacts", []);
    const keyOf = (name: string, phone: string, web: string) =>
      `${name}|${phone || web}`.toLowerCase().replace(/\s+/g, "");
    const seen = new Set(
      existing.map((c) =>
        keyOf(String(c.name), String(c.phone), String(c.website)),
      ),
    );
    const today = new Date().toISOString().slice(0, 10);
    const added: ColdContactLite[] = [];
    for (const row of subset) {
      const c = rowToContact(row);
      if (!c.name) continue;
      const k = keyOf(c.name, c.phone, c.website);
      if (seen.has(k)) continue;
      seen.add(k);
      added.push({
        id: generateId(),
        name: c.name,
        phone: c.phone,
        website: c.website,
        category: c.category,
        rating: c.rating,
        reviews: c.reviews,
        address: c.address,
        description: c.description.slice(0, 300),
        clase: "Monid",
        motivo: `Fuente: ${selected?.providerName || selected?.provider} ${selected?.endpoint}`,
        score: Math.round(50 + c.rating * 6 + Math.min(c.reviews, 200) / 10),
        stageId: "cs1",
        notes: "",
        addedAt: today,
        customFields: c.email
          ? [{ id: generateId(), label: "Email", value: c.email }]
          : [],
        outreachChannel: c.email ? "email" : c.phone ? "whatsapp" : "",
        followUps: [],
      });
    }
    saveToStorage("cold_contacts", [...added, ...existing]);
    flash(
      added.length
        ? `${added.length} contacto(s) agregados a Prospección${subset.length - added.length ? ` (${subset.length - added.length} duplicados/sin nombre omitidos)` : ""}.`
        : "No se agregó nada: todos eran duplicados o no tenían nombre.",
    );
  }

  function renderField(f: FormField) {
    return (
      <label key={f.key} className="block space-y-1">
        <span className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
          {f.name}
          {f.required && <span className="text-red-600">*</span>}
          {f.location !== "body" && (
            <span className="rounded bg-muted px-1 text-[9px] font-normal text-muted-foreground">
              {f.location === "queryParams" ? "query" : "ruta"}
            </span>
          )}
          <span className="text-[10px] font-normal text-muted-foreground">
            {f.kind === "array"
              ? "uno por línea"
              : f.kind === "json"
                ? "JSON"
                : ""}
          </span>
        </span>
        {f.kind === "boolean" ? (
          <select
            value={values[f.key] ?? "false"}
            onChange={(e) =>
              setValues((v) => ({ ...v, [f.key]: e.target.value }))
            }
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          >
            <option value="false">No</option>
            <option value="true">Sí</option>
          </select>
        ) : f.options && f.options.length > 0 ? (
          <select
            value={values[f.key] ?? ""}
            onChange={(e) =>
              setValues((v) => ({ ...v, [f.key]: e.target.value }))
            }
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          >
            <option value="">—</option>
            {f.options.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        ) : f.kind === "array" || f.kind === "json" ? (
          <textarea
            value={values[f.key] ?? ""}
            onChange={(e) =>
              setValues((v) => ({ ...v, [f.key]: e.target.value }))
            }
            rows={3}
            className="w-full rounded-md border bg-background px-3 py-2 font-mono text-xs focus:border-brand focus:outline-none"
          />
        ) : (
          <input
            type="text"
            inputMode={f.kind === "number" ? "decimal" : undefined}
            value={values[f.key] ?? ""}
            onChange={(e) =>
              setValues((v) => ({ ...v, [f.key]: e.target.value }))
            }
            className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:border-brand focus:outline-none"
          />
        )}
        {f.description && (
          <span className="block text-[11px] text-muted-foreground">
            {f.description}
          </span>
        )}
      </label>
    );
  }

  const hasKey = Boolean(deviceKey) || Boolean(balance);
  const priceLabel = formatPrice(details?.price || selected?.price);
  const paid = runInfo?.cost?.value ?? runInfo?.billing?.actualCost?.value;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 p-3 pb-24 sm:p-6 md:pb-6">
      {/* Encabezado */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold sm:text-2xl">
            Monid · Fuentes de datos
          </h1>
          <p className="text-sm text-muted-foreground">
            Busca leads y datos en Google Maps, LinkedIn, redes sociales y más.
            Elige una fuente, ejecútala e importa los resultados a Prospección.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border bg-card px-3 py-1.5 text-xs">
            <Wallet className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">Saldo</span>
            <span className="font-semibold">
              {balance ? formatMoney(balance.value, balance.currency) : "—"}
            </span>
          </div>
          <button
            onClick={() => void loadBalance()}
            className="rounded-lg border bg-background p-2 hover:bg-muted"
            aria-label="Actualizar saldo"
            title="Actualizar saldo"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setShowKeyPanel((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted"
          >
            <Key className="h-3.5 w-3.5" />
            {hasKey ? "Clave" : "Configurar clave"}
          </button>
          <a
            href="https://app.monid.ai"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-xs text-brand hover:underline"
          >
            <ExternalLink className="h-3 w-3" />
            Recargar saldo
          </a>
        </div>
      </div>

      {keyError && !showKeyPanel && (
        <div className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 break-words">{keyError}</span>
        </div>
      )}

      {showKeyPanel && (
        <div className="space-y-2 rounded-lg border bg-muted/30 p-4">
          <p className="text-xs font-semibold">API key de Monid</p>
          <p className="text-[11px] text-muted-foreground">
            {keySource === "env"
              ? "Hay una clave configurada en el servidor (MONID_API_KEY). "
              : keySource === "browser"
                ? "Usando la clave guardada en este navegador. "
                : ""}
            Créala en{" "}
            <a
              href="https://app.monid.ai/access/api-keys"
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand hover:underline"
            >
              app.monid.ai/access/api-keys
            </a>
            . Si la guardas aquí, queda solo en este navegador (no se sincroniza
            ni se sube al repositorio).
          </p>
          <div className="flex flex-wrap gap-2">
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="monid_live_..."
              className="min-w-[200px] flex-1 rounded-md border bg-background px-3 py-2 font-mono text-xs focus:border-brand focus:outline-none"
            />
            <button
              onClick={saveKey}
              disabled={!keyInput.trim()}
              className="rounded-md bg-brand px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
            >
              Guardar
            </button>
            {deviceKey && (
              <button
                onClick={removeKey}
                className="rounded-md border px-3 py-2 text-xs text-red-600 hover:bg-red-50"
              >
                Quitar
              </button>
            )}
          </div>
        </div>
      )}

      <MonidStatsBanner />

      <div className="-mx-1 flex gap-1 overflow-x-auto px-1">
        {(
          [
            ["buscar", "🔎 Buscar"],
            ["ranking", "📈 Ranking"],
            ["catalogo", "🗂️ Catálogo"],
            ["conectar", "🔌 Conectar agente"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium ${tab === id ? "border-brand bg-brand text-white" : "bg-background hover:bg-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "ranking" && (
        <MonidRankings
          onPickSource={(src) => void pickSource(src)}
          onSearchProvider={(p) => {
            setCatalogProvider(p);
            setTab("catalogo");
          }}
        />
      )}
      {tab === "catalogo" && (
        <MonidCatalog
          onPickSource={(src) => void pickSource(src)}
          initialProvider={catalogProvider}
        />
      )}
      {tab === "conectar" && <MonidSetup />}

      {/* Búsqueda */}
      {tab === "buscar" && (
        <>
          <div className="space-y-3 rounded-lg border bg-card p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void search(query);
              }}
              className="flex flex-wrap gap-2"
            >
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="¿Qué datos buscas? Ej: google maps businesses, linkedin profiles..."
                  className="w-full rounded-md border bg-background py-2 pl-9 pr-3 text-sm focus:border-brand focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={searching || !query.trim()}
                className="flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {searching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                Buscar fuentes
              </button>
            </form>
            <div className="flex flex-wrap gap-1.5">
              {MONID_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  onClick={() => void search(c.query)}
                  className="rounded-full border bg-background px-2.5 py-1 text-[11px] font-medium hover:bg-muted"
                >
                  {c.icon} {c.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Buscar fuentes es gratis; solo se cobra al ejecutar una. El precio
              aparece antes de confirmar.
            </p>
          </div>

          {searchError && (
            <div className="break-words rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900">
              {searchError}
            </div>
          )}

          {results && (
            <div className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Fuentes encontradas ({results.length})
              </h2>
              {results.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Sin resultados. Prueba con otras palabras (en inglés suele dar
                  más).
                </p>
              )}
              <div className="grid grid-cols-[minmax(0,1fr)] gap-2 md:grid-cols-[repeat(2,minmax(0,1fr))]">
                {results.map((r) => {
                  const active =
                    selected?.provider === r.provider &&
                    selected?.endpoint === r.endpoint;
                  return (
                    <button
                      key={`${r.provider}${r.endpoint}`}
                      onClick={() => void pickSource(r)}
                      className={`min-w-0 rounded-lg border p-3 text-left transition-colors ${
                        active
                          ? "border-brand bg-brand/5"
                          : "bg-card hover:bg-muted/40"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">
                            {r.endpoint.replace(/^\//, "")}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {r.providerName || r.provider}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                          {formatPrice(r.price)}
                        </span>
                      </div>
                      {r.description && (
                        <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
                          {r.description}
                        </p>
                      )}
                      {r.tags && r.tags.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {r.tags.slice(0, 4).map((t) => (
                            <span
                              key={t}
                              className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Formulario de ejecución */}
      {selected && (
        <div ref={formRef} className="space-y-4 rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold">
                {selected.endpoint.replace(/^\//, "")}
              </h2>
              <p className="text-xs text-muted-foreground">
                {details?.providerName ||
                  selected.providerName ||
                  selected.provider}{" "}
                · {priceLabel}
              </p>
            </div>
            {details?.docUrl && (
              <a
                href={details.docUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs text-brand hover:underline"
              >
                <ExternalLink className="h-3 w-3" />
                Documentación
              </a>
            )}
          </div>
          {(details?.summary ||
            details?.description ||
            selected.description) && (
            <p className="text-sm text-muted-foreground">
              {details?.summary || details?.description || selected.description}
            </p>
          )}
          {details?.notes && details.notes.length > 0 && (
            <ul className="list-disc space-y-0.5 rounded-md bg-amber-50 px-6 py-2 text-[11px] text-amber-900">
              {details.notes.slice(0, 5).map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          )}
          {details?.price?.notes && details.price.notes.length > 0 && (
            <p className="text-[11px] text-muted-foreground">
              {details.price.notes.join(" · ")}
            </p>
          )}

          {loadingDetails && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Leyendo parámetros de la fuente…
            </p>
          )}

          {details && (
            <>
              {!useJson && fields.length > 0 && (
                <div className="space-y-3">
                  {fields.filter((f) => f.required).map((f) => renderField(f))}
                  {fields.some((f) => !f.required) && (
                    <details
                      open={!fields.some((f) => f.required)}
                      className="rounded-md border bg-muted/20 px-3 py-2"
                    >
                      <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
                        Opciones adicionales (
                        {fields.filter((f) => !f.required).length})
                      </summary>
                      <div className="mt-3 space-y-3">
                        {fields
                          .filter((f) => !f.required)
                          .map((f) => renderField(f))}
                      </div>
                    </details>
                  )}
                </div>
              )}

              {useJson && (
                <label className="block space-y-1">
                  <span className="text-xs font-medium">
                    Parámetros (JSON: body, queryParams, pathParams)
                  </span>
                  <textarea
                    value={jsonText}
                    onChange={(e) => setJsonText(e.target.value)}
                    rows={6}
                    className="w-full rounded-md border bg-background px-3 py-2 font-mono text-xs focus:border-brand focus:outline-none"
                  />
                </label>
              )}

              {fields.length > 0 && (
                <button
                  onClick={() => {
                    if (!useJson) {
                      const { input } = buildInput(fields, values);
                      setJsonText(JSON.stringify(input, null, 2));
                    }
                    setUseJson((v) => !v);
                  }}
                  className="text-[11px] text-brand hover:underline"
                >
                  {useJson
                    ? "Volver al formulario"
                    : "Editar como JSON (avanzado)"}
                </button>
              )}

              {confirming ? (
                <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3">
                  <p className="text-xs text-amber-900">
                    Esto consumirá saldo de tu wallet de Monid:{" "}
                    <strong>{priceLabel}</strong>. ¿Ejecutar ahora?
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => void execute()}
                      className="flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-xs font-medium text-white"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Sí, ejecutar
                    </button>
                    <button
                      onClick={() => setConfirming(false)}
                      className="rounded-md border bg-background px-4 py-2 text-xs"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => {
                    const { error } = currentInput();
                    if (error) {
                      setRunError(error);
                      return;
                    }
                    setRunError("");
                    setConfirming(true);
                  }}
                  disabled={running}
                  className="flex items-center gap-1.5 rounded-md bg-brand px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50"
                >
                  {running ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  {running
                    ? `Ejecutando… (${runInfo?.status || "iniciando"})`
                    : "Ejecutar fuente"}
                </button>
              )}
            </>
          )}

          {runError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 break-words">{runError}</span>
            </div>
          )}
        </div>
      )}

      {/* Resultados */}
      {rows.length > 0 && (
        <div className="space-y-3 rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">
                Resultados ({rows.length})
              </h2>
              <p className="text-[11px] text-muted-foreground">
                {checked.size} seleccionado(s)
                {typeof paid === "number"
                  ? ` · Costo: ${formatMoney(paid)}`
                  : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() =>
                  setChecked(
                    checked.size === rows.length
                      ? new Set()
                      : new Set(rows.map((_, i) => i)),
                  )
                }
                className="rounded-md border bg-background px-3 py-1.5 text-xs hover:bg-muted"
              >
                {checked.size === rows.length
                  ? "Quitar todos"
                  : "Seleccionar todos"}
              </button>
              <button
                onClick={exportCsv}
                disabled={checked.size === 0}
                className="flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>
              <button
                onClick={importToProspecting}
                disabled={checked.size === 0}
                className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Agregar a Prospección
              </button>
            </div>
          </div>
          <div className="-mx-4 overflow-x-auto sm:mx-0">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="w-8 px-2 py-2" />
                  {columns.map((c) => (
                    <th key={c} className="px-2 py-2 font-medium">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {flatRows.slice(0, 200).map((r, i) => (
                  <tr
                    key={i}
                    className="border-b last:border-0 hover:bg-muted/30"
                  >
                    <td className="px-2 py-2">
                      <input
                        type="checkbox"
                        checked={checked.has(i)}
                        onChange={() => toggleRow(i)}
                        aria-label={`Seleccionar fila ${i + 1}`}
                        className="h-3.5 w-3.5"
                      />
                    </td>
                    {columns.map((c) => (
                      <td
                        key={c}
                        className="max-w-[220px] truncate px-2 py-2"
                        title={r[c]}
                      >
                        {r[c] || "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > 200 && (
            <p className="text-[11px] text-muted-foreground">
              Mostrando 200 de {rows.length}. CSV y la importación incluyen
              todos los seleccionados.
            </p>
          )}
        </div>
      )}

      {toast && (
        <div className="fixed bottom-4 left-1/2 z-[95] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg bg-foreground px-4 py-2 text-xs font-medium text-background shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
