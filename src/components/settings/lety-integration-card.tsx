"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Bot,
  Check,
  Copy,
  ExternalLink,
  RefreshCw,
  Send,
} from "lucide-react";
import { submitLetyEvent } from "@/lib/support-store";
import { LETY_TOOLS_SCHEMA } from "@/lib/lety";

type PingStatus = {
  ok: boolean;
  tokenConfigured: boolean;
  organizationConfigured: boolean;
  timestamp: string;
};

type WebhookStatus = {
  ok: boolean;
  secretConfigured: boolean;
  organizationConfigured: boolean;
};

export function LetyIntegrationCard() {
  const [origin, setOrigin] = useState("http://localhost:3001");
  const [copied, setCopied] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [pingStatus, setPingStatus] = useState<PingStatus | null>(null);
  const [webhookStatus, setWebhookStatus] = useState<WebhookStatus | null>(null);
  const [testError, setTestError] = useState("");

  // Simulador real de llegada desde un agente Lety.ai -> Bandeja Unificada
  const [simForm, setSimForm] = useState({
    name: "",
    contact: "",
    agentName: "Lety Ventas",
    text: "",
    reason: "",
  });
  const [simNotice, setSimNotice] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
    void checkEndpoints();
  }, []);

  async function checkEndpoints() {
    setTesting(true);
    setTestError("");
    try {
      const [pingRes, whRes] = await Promise.all([
        fetch("/api/lety/tools/ping", { cache: "no-store" }),
        fetch("/api/webhooks/lety", { cache: "no-store" }),
      ]);
      if (pingRes.ok) {
        setPingStatus((await pingRes.json()) as PingStatus);
      } else {
        setTestError(`Ping respondió HTTP ${pingRes.status}`);
      }
      if (whRes.ok) {
        setWebhookStatus((await whRes.json()) as WebhookStatus);
      }
    } catch {
      setTestError("No se pudo conectar con los endpoints locales de Lety.ai.");
    } finally {
      setTesting(false);
    }
  }

  function copy(value: string, id: string) {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopied(id);
    setTimeout(() => setCopied(null), 1800);
  }

  function runTestEvent() {
    if (!simForm.text.trim()) return;
    const created = submitLetyEvent({
      name: simForm.name || "Cliente desde Lety",
      contact: simForm.contact || "+57 300 000 0000",
      agentName: simForm.agentName || "Lety Ventas",
      text: simForm.text,
      reason: simForm.reason,
    });
    setSimForm({ ...simForm, text: "", reason: "" });
    setSimNotice(
      `Evento enviado a Bandeja Unificada (canal Lety.ai)${created.assignee ? ` y asignado a ${created.assignee}` : ""}.`
    );
  }

  const schemaUrl = `${origin}/api/lety/tools-schema`;
  const webhookUrl = `${origin}/api/webhooks/lety`;

  return (
    <div className="rounded-lg border border-violet-300 dark:border-violet-800 bg-card overflow-hidden">
      <div className="px-5 py-4 bg-violet-50 dark:bg-violet-950/40 border-b flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-700 text-white">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-semibold">Lety.ai (Agentes IA, WhatsApp y Web)</h4>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                API real lista
              </span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300">
              Conecta tus agentes de Lety.ai mediante Custom HTTP Tools (snake_case) y Webhook entrante.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => void checkEndpoints()}
            disabled={testing}
            className="flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${testing ? "animate-spin" : ""}`} />
            Probar conexión
          </button>
          <a
            href="https://lety.ai"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-xs text-brand hover:underline"
          >
            <ExternalLink className="h-3 w-3" />lety.ai
          </a>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {/* Estado real del servidor */}
        <div className="grid grid-cols-1 gap-2 xl:grid-cols-3 text-xs">
          <div className="min-w-0 rounded border bg-muted/30 p-3">
            <p className="text-slate-600 dark:text-slate-300 flex items-center gap-1">
              <Activity className="h-3.5 w-3.5 shrink-0" />Endpoint Tools
            </p>
            <p className={`mt-1 font-semibold break-words ${pingStatus?.ok ? "text-emerald-800 dark:text-emerald-300" : "text-foreground"}`}>
              {pingStatus?.ok ? "En línea" : testError || "Sin comprobar"}
            </p>
          </div>
          <div className="min-w-0 rounded border bg-muted/30 p-3">
            <p className="text-slate-600 dark:text-slate-300 break-all">LETY_API_TOKEN (.env)</p>
            <p className={`mt-1 font-semibold ${pingStatus?.tokenConfigured ? "text-emerald-800 dark:text-emerald-300" : "text-amber-800 dark:text-amber-300"}`}>
              {pingStatus?.tokenConfigured ? "Configurado" : "Pendiente en .env"}
            </p>
          </div>
          <div className="min-w-0 rounded border bg-muted/30 p-3">
            <p className="text-slate-600 dark:text-slate-300 break-all">LETY_WEBHOOK_SECRET (.env)</p>
            <p className={`mt-1 font-semibold ${webhookStatus?.secretConfigured ? "text-emerald-800 dark:text-emerald-300" : "text-amber-800 dark:text-amber-300"}`}>
              {webhookStatus?.secretConfigured ? "Configurado" : "Pendiente en .env"}
            </p>
          </div>
        </div>

        {/* URLs copiables */}
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground">URL del esquema de herramientas (para pegar en Lety.ai)</label>
            <div className="mt-1 flex gap-2">
              <code className="flex-1 truncate rounded border bg-muted/40 px-3 py-2 text-xs">{schemaUrl}</code>
              <button onClick={() => copy(schemaUrl, "schema")} className="rounded border px-3 py-1.5 text-xs hover:bg-muted">
                {copied === "schema" ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">URL del Webhook entrante (eventos desde Lety.ai)</label>
            <div className="mt-1 flex gap-2">
              <code className="flex-1 truncate rounded border bg-muted/40 px-3 py-2 text-xs">{webhookUrl}</code>
              <button onClick={() => copy(webhookUrl, "webhook")} className="rounded border px-3 py-1.5 text-xs hover:bg-muted">
                {copied === "webhook" ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Lista adaptable de herramientas */}
        <div className="space-y-2">
          <h5 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Herramientas Custom HTTP disponibles ({LETY_TOOLS_SCHEMA.length})
          </h5>
          <div className="space-y-2 lg:hidden">
            {LETY_TOOLS_SCHEMA.map((t) => (
              <div key={t.name} className="rounded border bg-muted/20 p-3 space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-brand break-all">{t.name}</span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium shrink-0">{t.method}</span>
                </div>
                <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300 break-all">{t.path}</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">{t.description}</p>
              </div>
            ))}
          </div>
          <div className="hidden lg:block overflow-x-auto rounded border">
            <table className="w-full text-xs">
              <thead className="bg-muted/40 text-left text-[11px] text-muted-foreground border-b">
                <tr>
                  <th className="px-3 py-2">Herramienta</th>
                  <th className="px-3 py-2">Método</th>
                  <th className="px-3 py-2">Ruta</th>
                  <th className="px-3 py-2">Propósito</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {LETY_TOOLS_SCHEMA.map((t) => (
                  <tr key={t.name}>
                    <td className="px-3 py-2 font-mono font-medium text-brand">{t.name}</td>
                    <td className="px-3 py-2">{t.method}</td>
                    <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-300">{t.path}</td>
                    <td className="px-3 py-2 text-slate-700 dark:text-slate-300">{t.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Prueba de escalamiento hacia Bandeja Unificada */}
        <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
          <div>
            <h5 className="text-xs font-semibold">Probar llegada de chat / escalamiento desde Lety.ai</h5>
            <p className="text-[11px] text-muted-foreground">
              Crea una conversación real en el canal Lety.ai dentro de la Bandeja Unificada y ejecuta tus reglas de asignación automática.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2 xl:grid-cols-3">
            <input
              value={simForm.name}
              onChange={(e) => setSimForm({ ...simForm, name: e.target.value })}
              placeholder="Nombre del cliente"
              className="rounded border bg-background px-2.5 py-1.5 text-xs"
            />
            <input
              value={simForm.contact}
              onChange={(e) => setSimForm({ ...simForm, contact: e.target.value })}
              placeholder="Teléfono o correo"
              className="rounded border bg-background px-2.5 py-1.5 text-xs"
            />
            <input
              value={simForm.agentName}
              onChange={(e) => setSimForm({ ...simForm, agentName: e.target.value })}
              placeholder="Nombre del agente Lety"
              className="rounded border bg-background px-2.5 py-1.5 text-xs"
            />
          </div>
          <input
            value={simForm.text}
            onChange={(e) => setSimForm({ ...simForm, text: e.target.value })}
            placeholder="Mensaje del cliente *"
            className="w-full rounded border bg-background px-2.5 py-1.5 text-xs"
          />
          <input
            value={simForm.reason}
            onChange={(e) => setSimForm({ ...simForm, reason: e.target.value })}
            placeholder="Motivo de escalamiento a humano (opcional)"
            className="w-full rounded border bg-background px-2.5 py-1.5 text-xs"
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={runTestEvent}
              disabled={!simForm.text.trim()}
              className="flex items-center gap-1.5 rounded-md bg-violet-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-violet-800 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />Enviar a Bandeja
            </button>
            {simNotice && (
              <span className="text-xs text-emerald-700 dark:text-emerald-300">
                {simNotice}{" "}
                <Link href="/preview/inbox" className="font-semibold underline">Abrir Bandeja</Link>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
