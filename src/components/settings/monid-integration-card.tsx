"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Check, ClipboardCopy, ExternalLink, Key, Loader2, RefreshCw, Wallet } from "lucide-react";

// Misma clave de navegador que usa la página Monid. No lleva prefijo "localrank_": no se sincroniza a la nube.
const DEVICE_KEY = "monid_device_api_key";
const SKILL_CMD = "set up https://monid.ai/SKILL.md";

type BalanceResponse = {
  ok: boolean;
  error?: string;
  keySource?: string;
  balance?: { value?: number; currency?: string };
  held?: { value?: number };
};

function money(v?: number, currency = "USD"): string {
  if (typeof v !== "number") return "—";
  const digits = Math.round(v * 100) / 100 === v ? 2 : 4;
  return `${v.toFixed(digits)} ${currency}`;
}

export function MonidIntegrationCard() {
  const pathname = usePathname() || "";
  const monidHref = pathname.startsWith("/preview") ? "/preview/monid" : "/monid";

  const [deviceKey, setDeviceKey] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<BalanceResponse | null>(null);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  const check = useCallback(async (key: string): Promise<BalanceResponse> => {
    try {
      const res = await fetch("/api/monid", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(key ? { "x-monid-key": key } : {}) },
        body: JSON.stringify({ action: "balance" }),
      });
      return (await res.json()) as BalanceResponse;
    } catch {
      return { ok: false, error: "No se pudo consultar Monid." };
    }
  }, []);

  useEffect(() => {
    const k = localStorage.getItem(DEVICE_KEY) || "";
    setDeviceKey(k);
    setReady(true);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setStatus(await check(deviceKey));
    setLoading(false);
  }, [check, deviceKey]);

  useEffect(() => {
    if (ready) void refresh();
  }, [ready, refresh]);

  async function saveAndValidate() {
    const key = keyInput.trim();
    if (!key) return;
    setLoading(true);
    setNotice("");
    const res = await check(key);
    setLoading(false);
    if (res.ok) {
      localStorage.setItem(DEVICE_KEY, key);
      setDeviceKey(key);
      setKeyInput("");
      setStatus(res);
      setNotice("Clave validada y guardada en este navegador. Ya puedes ejecutar fuentes de datos.");
    } else {
      setStatus(res);
    }
  }

  function removeKey() {
    localStorage.removeItem(DEVICE_KEY);
    setDeviceKey("");
    setNotice("Clave eliminada de este navegador.");
  }

  async function copySkill() {
    try {
      await navigator.clipboard.writeText(SKILL_CMD);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* portapapeles bloqueado */
    }
  }

  const connected = Boolean(status?.ok);

  return (
    <div className="overflow-hidden rounded-lg border border-emerald-200 bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/50 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-black text-sm font-bold text-white">M</div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-semibold">Monid · Fuentes de datos</h4>
              {connected && (
                <span className="flex items-center gap-1 rounded-full bg-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                  <Check className="h-3 w-3" />Conectado
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Más de 4.600 fuentes (Google Maps, LinkedIn, Instagram, emails, SEO…) con una sola clave y pago por uso.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => void refresh()}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Actualizar
          </button>
          <a
            href="https://app.monid.ai/access/api-keys"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-xs text-brand hover:underline"
          >
            <ExternalLink className="h-3 w-3" />Obtener clave
          </a>
        </div>
      </div>

      <div className="space-y-4 p-5">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 text-xs sm:grid-cols-[repeat(3,minmax(0,1fr))]">
          <div className="rounded border bg-muted/30 p-3">
            <p className="text-muted-foreground">Estado</p>
            <p className={`mt-1 font-semibold ${connected ? "text-emerald-700" : "text-amber-700"}`}>
              {loading && !status ? "Consultando…" : connected ? "Clave válida" : "Sin clave válida"}
            </p>
          </div>
          <div className="rounded border bg-muted/30 p-3">
            <p className="flex items-center gap-1 text-muted-foreground"><Wallet className="h-3 w-3" />Saldo</p>
            <p className="mt-1 font-semibold">{connected ? money(status?.balance?.value, status?.balance?.currency) : "—"}</p>
          </div>
          <div className="rounded border bg-muted/30 p-3">
            <p className="text-muted-foreground">Clave</p>
            <p className="mt-1 font-semibold">
              {deviceKey ? `Guardada (…${deviceKey.slice(-4)})` : status?.keySource === "env" ? "En el servidor (.env)" : "Pendiente"}
            </p>
          </div>
        </div>

        <div className="space-y-2 rounded-lg border bg-muted/20 p-4">
          <label className="flex items-center gap-1.5 text-xs font-medium">
            <Key className="h-3.5 w-3.5 text-muted-foreground" />
            API key de Monid
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              type={showKey ? "text" : "password"}
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="monid_live_xxxxxxxx"
              className="min-w-[200px] flex-1 rounded-md border bg-background px-3 py-2 font-mono text-xs focus:border-brand focus:outline-none"
            />
            <button onClick={() => setShowKey((v) => !v)} className="rounded-md border px-3 py-2 text-xs hover:bg-muted">
              {showKey ? "Ocultar" : "Ver"}
            </button>
            <button
              onClick={() => void saveAndValidate()}
              disabled={loading || !keyInput.trim()}
              className="flex items-center gap-1.5 rounded-md bg-black px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Validar y guardar
            </button>
            {deviceKey && (
              <button onClick={removeKey} className="rounded-md border px-3 py-2 text-xs text-red-600 hover:bg-red-50">
                Quitar
              </button>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Se valida en vivo con Monid y se guarda solo en este navegador (no se sube al repositorio ni se sincroniza). Para dejarla fija para todos, define <code>MONID_API_KEY</code> en Vercel o en tu <code>.env</code>.
          </p>
        </div>

        {notice && (
          <div className="rounded border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">{notice}</div>
        )}
        {status && !status.ok && status.error && (
          <div className="break-words rounded border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">{status.error}</div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Link href={monidHref} className="rounded-md bg-brand px-4 py-2 text-xs font-medium text-white hover:opacity-90">
            Abrir Monid (buscar y ejecutar fuentes)
          </Link>
          <button
            onClick={() => void copySkill()}
            className="flex items-center gap-1.5 rounded-md border bg-background px-3 py-2 text-xs hover:bg-muted"
            title="Pégalo en el chat de tu agente para conectarlo a Monid"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
            <code className="font-mono">{SKILL_CMD}</code>
          </button>
          <a href="https://monid.ai/rankings" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-brand hover:underline">
            <ExternalLink className="h-3 w-3" />Rankings
          </a>
          <a href="https://app.monid.ai" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-brand hover:underline">
            <ExternalLink className="h-3 w-3" />Recargar saldo
          </a>
        </div>
      </div>
    </div>
  );
}
