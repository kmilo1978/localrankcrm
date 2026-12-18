"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Globe,
  MessageSquare,
  Send,
  ShieldCheck,
  Star,
} from "lucide-react";
import { loadFromStorage } from "@/lib/local-storage";
import {
  appendAuditLog,
  getCsatStats,
  loadCsatConfig,
  loadSlaPolicies,
  loadWidgetConfig,
  normalizeConversation,
  PRIORITY_META,
  saveCsatConfig,
  saveSlaPolicies,
  saveWidgetConfig,
  submitWidgetMessage,
  type CsatConfig,
  type SlaPolicy,
  type SupportConversation,
  type WidgetConfig,
} from "@/lib/support-store";

type Tab = "sla" | "csat" | "widget";

export default function SupportSettingsPage() {
  const [tab, setTab] = useState<Tab>("sla");
  const [policies, setPolicies] = useState<SlaPolicy[]>([]);
  const [csatConfig, setCsatConfig] = useState<CsatConfig | null>(null);
  const [widgetConfig, setWidgetConfig] = useState<WidgetConfig | null>(null);
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  // Live simulator
  const [simOpen, setSimOpen] = useState(true);
  const [simForm, setSimForm] = useState({ name: "", email: "", text: "" });
  const [simSent, setSimSent] = useState("");

  useEffect(() => {
    setPolicies(loadSlaPolicies());
    setCsatConfig(loadCsatConfig());
    setWidgetConfig(loadWidgetConfig());
    setConversations(loadFromStorage<SupportConversation[]>("inbox_conversations", []).map(normalizeConversation));
  }, []);

  function flash(msg: string) {
    setNotice(msg);
    setTimeout(() => setNotice(""), 2400);
  }

  function updatePolicy(id: string, patch: Partial<SlaPolicy>) {
    const next = policies.map((p) => (p.id === id ? { ...p, ...patch } : p));
    setPolicies(next);
    saveSlaPolicies(next);
  }

  function saveAllPolicies() {
    saveSlaPolicies(policies);
    appendAuditLog({
      type: "support",
      user: "Demo User",
      action: "Políticas SLA actualizadas",
      detail: `${policies.filter((p) => p.enabled).length} políticas activas`,
      target: "SLA",
      status: "success",
    });
    flash("Políticas SLA guardadas");
  }

  function handleSaveCsat() {
    if (!csatConfig) return;
    saveCsatConfig(csatConfig);
    appendAuditLog({
      type: "support",
      user: "Demo User",
      action: "Configuración CSAT actualizada",
      detail: csatConfig.enabled ? "Encuesta activa" : "Encuesta desactivada",
      target: "CSAT",
      status: "success",
    });
    flash("Configuración CSAT guardada");
  }

  function handleSaveWidget() {
    if (!widgetConfig) return;
    saveWidgetConfig(widgetConfig);
    appendAuditLog({
      type: "support",
      user: "Demo User",
      action: "Widget Live Chat actualizado",
      detail: widgetConfig.title,
      target: "Live Chat",
      status: "success",
    });
    flash("Configuración del Widget guardada");
  }

  function sendSimulator() {
    if (!simForm.text.trim()) return;
    const created = submitWidgetMessage({
      name: simForm.name || "Visitante de prueba",
      email: simForm.email || "visitante@ejemplo.com",
      text: simForm.text,
    });
    setSimForm({ name: "", email: "", text: "" });
    setSimSent(`Enviado a Bandeja Unificada${created.assignee ? ` (asignado a ${created.assignee})` : ""}.`);
    setConversations(loadFromStorage<SupportConversation[]>("inbox_conversations", []).map(normalizeConversation));
  }

  const csatStats = getCsatStats(conversations);
  const embedSnippet = widgetConfig
    ? `<script>\n  window.LocalRankChat = {\n    title: ${JSON.stringify(widgetConfig.title)},\n    subtitle: ${JSON.stringify(widgetConfig.subtitle)},\n    color: ${JSON.stringify(widgetConfig.primaryColor)},\n    position: ${JSON.stringify(widgetConfig.position)},\n    welcome: ${JSON.stringify(widgetConfig.welcomeMessage)}\n  };\n</script>\n<script src="https://tu-dominio.com/widget.js" async></script>`
    : "";

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <ShieldCheck className="h-6 w-6 text-brand" />SLA, CSAT & Widget Chat en Vivo
            </h1>
            <p className="text-sm text-muted-foreground">
              Control de tiempos de respuesta, satisfacción del cliente y chat embebible para tu sitio web.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {notice && <span className="rounded-md bg-emerald-100 px-3 py-1.5 text-xs font-medium text-emerald-800">{notice}</span>}
            <Link href="/preview/inbox" className="rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-muted">
              Ir a Bandeja Unificada
            </Link>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b pb-3">
          <button onClick={() => setTab("sla")} className={`flex items-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-medium ${tab === "sla" ? "bg-brand text-white" : "border hover:bg-muted"}`}>
            <ShieldCheck className="h-4 w-4" />Políticas SLA
          </button>
          <button onClick={() => setTab("csat")} className={`flex items-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-medium ${tab === "csat" ? "bg-brand text-white" : "border hover:bg-muted"}`}>
            <Star className="h-4 w-4" />Encuestas CSAT
          </button>
          <button onClick={() => setTab("widget")} className={`flex items-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-medium ${tab === "widget" ? "bg-brand text-white" : "border hover:bg-muted"}`}>
            <Globe className="h-4 w-4" />Widget Chat en Vivo
          </button>
        </div>

        {/* TAB SLA */}
        {tab === "sla" && (
          <div className="space-y-4">
            {/* Tarjetas adaptables en móvil y tablet */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden">
              {policies.map((p) => (
                <div key={p.id} className="rounded-lg border bg-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded px-2 py-0.5 text-xs font-medium ${PRIORITY_META[p.priority].className}`}>
                      {p.name}
                    </span>
                    <button
                      onClick={() => updatePolicy(p.id, { enabled: !p.enabled })}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${p.enabled ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300" : "bg-muted text-muted-foreground"}`}
                    >
                      {p.enabled ? "Activa" : "Inactiva"}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-muted-foreground block">1ra respuesta (min)</span>
                      <input
                        type="number"
                        min={1}
                        value={p.firstResponseMinutes}
                        onChange={(e) => updatePolicy(p.id, { firstResponseMinutes: Math.max(1, Number(e.target.value)) })}
                        className="w-full rounded border bg-background px-2 py-1.5 text-sm"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-muted-foreground block">Resolución (min)</span>
                      <input
                        type="number"
                        min={1}
                        value={p.resolutionMinutes}
                        onChange={(e) => updatePolicy(p.id, { resolutionMinutes: Math.max(1, Number(e.target.value)) })}
                        className="w-full rounded border bg-background px-2 py-1.5 text-sm"
                      />
                    </label>
                  </div>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={p.businessHoursOnly}
                      onChange={(e) => updatePolicy(p.id, { businessHoursOnly: e.target.checked })}
                    />
                    {p.businessHoursOnly ? "Solo horario hábil" : "Atención 24/7"}
                  </label>
                </div>
              ))}
            </div>

            {/* Tabla completa en escritorio */}
            <div className="hidden lg:block rounded-lg border bg-card overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Prioridad</th>
                    <th className="px-4 py-3">1ra respuesta (min)</th>
                    <th className="px-4 py-3">Resolución (min)</th>
                    <th className="px-4 py-3">Horario laboral</th>
                    <th className="px-4 py-3">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {policies.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3">
                        <span className={`rounded px-2 py-0.5 text-xs font-medium ${PRIORITY_META[p.priority].className}`}>
                          {p.name}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min={1}
                          value={p.firstResponseMinutes}
                          onChange={(e) => updatePolicy(p.id, { firstResponseMinutes: Math.max(1, Number(e.target.value)) })}
                          className="w-24 rounded border bg-background px-2 py-1 text-sm"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min={1}
                          value={p.resolutionMinutes}
                          onChange={(e) => updatePolicy(p.id, { resolutionMinutes: Math.max(1, Number(e.target.value)) })}
                          className="w-24 rounded border bg-background px-2 py-1 text-sm"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <label className="flex items-center gap-2 text-xs">
                          <input
                            type="checkbox"
                            checked={p.businessHoursOnly}
                            onChange={(e) => updatePolicy(p.id, { businessHoursOnly: e.target.checked })}
                          />
                          {p.businessHoursOnly ? "Solo horario hábil" : "24/7"}
                        </label>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => updatePolicy(p.id, { enabled: !p.enabled })}
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${p.enabled ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300" : "bg-muted text-muted-foreground"}`}
                        >
                          {p.enabled ? "Activa" : "Inactiva"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button onClick={saveAllPolicies} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover">
              Guardar políticas SLA
            </button>
          </div>
        )}

        {/* TAB CSAT */}
        {tab === "csat" && csatConfig && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-lg border bg-card p-5 space-y-4">
              <h2 className="font-semibold">Configuración de encuesta</h2>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={csatConfig.enabled}
                  onChange={(e) => setCsatConfig({ ...csatConfig, enabled: e.target.checked })}
                />
                Habilitar encuestas CSAT en conversaciones
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={csatConfig.autoSendOnResolve}
                  onChange={(e) => setCsatConfig({ ...csatConfig, autoSendOnResolve: e.target.checked })}
                />
                Activar automáticamente al resolver un chat
              </label>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Pregunta principal</label>
                <input
                  value={csatConfig.question}
                  onChange={(e) => setCsatConfig({ ...csatConfig, question: e.target.value })}
                  className="mt-1 w-full rounded border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Mensaje de comentario opcional</label>
                <input
                  value={csatConfig.followUpPrompt}
                  onChange={(e) => setCsatConfig({ ...csatConfig, followUpPrompt: e.target.value })}
                  className="mt-1 w-full rounded border bg-background px-3 py-2 text-sm"
                />
              </div>
              <button onClick={handleSaveCsat} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover">
                Guardar CSAT
              </button>
            </div>

            <div className="rounded-lg border bg-card p-5 space-y-4">
              <h2 className="font-semibold">Resultados reales</h2>
              {csatStats.total === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Todavía no hay respuestas CSAT. Resuelve una conversación en la Bandeja Unificada para registrar la primera calificación.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-lg bg-muted/40 p-3">
                      <p className="text-2xl font-bold">{csatStats.average}/5</p>
                      <p className="text-[11px] text-muted-foreground">Promedio</p>
                    </div>
                    <div className="rounded-lg bg-muted/40 p-3">
                      <p className="text-2xl font-bold text-emerald-700">{csatStats.pctSatisfied}%</p>
                      <p className="text-[11px] text-muted-foreground">Satisfechos</p>
                    </div>
                    <div className="rounded-lg bg-muted/40 p-3">
                      <p className="text-2xl font-bold">{csatStats.total}</p>
                      <p className="text-[11px] text-muted-foreground">Respuestas</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {csatStats.distribution.map((row) => (
                      <div key={row.stars} className="flex items-center gap-2 text-xs">
                        <span className="w-10 font-medium">{row.stars} ★</span>
                        <div className="flex-1 h-2.5 rounded-full bg-muted overflow-hidden">
                          <div className="h-2.5 rounded-full bg-amber-400" style={{ width: `${row.pct}%` }} />
                        </div>
                        <span className="w-14 text-right text-muted-foreground">{row.count} ({row.pct}%)</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* TAB WIDGET */}
        {tab === "widget" && widgetConfig && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-lg border bg-card p-5 space-y-3">
              <h2 className="font-semibold">Personalizar Widget</h2>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={widgetConfig.enabled}
                  onChange={(e) => setWidgetConfig({ ...widgetConfig, enabled: e.target.checked })}
                />
                Widget habilitado
              </label>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Título</label>
                <input value={widgetConfig.title} onChange={(e) => setWidgetConfig({ ...widgetConfig, title: e.target.value })} className="mt-1 w-full rounded border bg-background px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Subtítulo</label>
                <input value={widgetConfig.subtitle} onChange={(e) => setWidgetConfig({ ...widgetConfig, subtitle: e.target.value })} className="mt-1 w-full rounded border bg-background px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Mensaje de bienvenida</label>
                <textarea value={widgetConfig.welcomeMessage} onChange={(e) => setWidgetConfig({ ...widgetConfig, welcomeMessage: e.target.value })} rows={2} className="mt-1 w-full rounded border bg-background px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Color principal</label>
                  <input type="color" value={widgetConfig.primaryColor} onChange={(e) => setWidgetConfig({ ...widgetConfig, primaryColor: e.target.value })} className="mt-1 h-9 w-full rounded border bg-background p-1" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Posición</label>
                  <select value={widgetConfig.position} onChange={(e) => setWidgetConfig({ ...widgetConfig, position: e.target.value as WidgetConfig["position"] })} className="mt-1 w-full rounded border bg-background px-3 py-2 text-sm">
                    <option value="bottom-right">Abajo derecha</option>
                    <option value="bottom-left">Abajo izquierda</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Dominios permitidos</label>
                <input value={widgetConfig.allowedDomains} onChange={(e) => setWidgetConfig({ ...widgetConfig, allowedDomains: e.target.value })} className="mt-1 w-full rounded border bg-background px-3 py-2 text-sm" />
              </div>
              <button onClick={handleSaveWidget} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover">
                Guardar configuración
              </button>

              <div className="pt-3 border-t space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Código para pegar en tu web</span>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(embedSnippet);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="flex items-center gap-1 rounded border px-2 py-1 text-[11px] hover:bg-muted"
                  >
                    {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    {copied ? "Copiado" : "Copiar"}
                  </button>
                </div>
                <pre className="overflow-x-auto rounded bg-slate-900 p-3 text-[11px] text-slate-100">{embedSnippet}</pre>
                <p className="text-[11px] text-muted-foreground">
                  Nota: para recibir tráfico real desde un dominio externo deberás publicar el script <code>widget.js</code> en tu servidor de producción.
                </p>
              </div>
            </div>

            {/* Simulador interactivo real */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Probar envío directo a la Bandeja</h2>
                <button onClick={() => setSimOpen(!simOpen)} className="text-xs text-brand hover:underline">
                  {simOpen ? "Ocultar" : "Mostrar"} simulador
                </button>
              </div>
              {simOpen && (
                <div className="mx-auto max-w-sm overflow-hidden rounded-xl border bg-card shadow-md">
                  <div className="px-4 py-3 text-white" style={{ backgroundColor: widgetConfig.primaryColor }}>
                    <div className="flex items-center gap-2">
                      <MessageSquare className="h-4 w-4" />
                      <div>
                        <p className="text-sm font-semibold">{widgetConfig.title}</p>
                        <p className="text-[11px] opacity-90">{widgetConfig.subtitle}</p>
                      </div>
                    </div>
                  </div>
                  <div className="p-4 space-y-3">
                    <div className="rounded-lg bg-muted p-3 text-xs">
                      {widgetConfig.welcomeMessage}
                    </div>
                    <input value={simForm.name} onChange={(e) => setSimForm({ ...simForm, name: e.target.value })} placeholder="Tu nombre" className="w-full rounded border bg-background px-3 py-2 text-xs" />
                    <input value={simForm.email} onChange={(e) => setSimForm({ ...simForm, email: e.target.value })} placeholder="Tu correo" className="w-full rounded border bg-background px-3 py-2 text-xs" />
                    <textarea value={simForm.text} onChange={(e) => setSimForm({ ...simForm, text: e.target.value })} rows={3} placeholder="Escribe un mensaje de prueba..." className="w-full rounded border bg-background px-3 py-2 text-xs" />
                    <button
                      onClick={sendSimulator}
                      disabled={!simForm.text.trim()}
                      className="flex w-full items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium text-white disabled:opacity-50"
                      style={{ backgroundColor: widgetConfig.primaryColor }}
                    >
                      <Send className="h-3.5 w-3.5" />Enviar mensaje de prueba
                    </button>
                    {simSent && (
                      <div className="rounded bg-emerald-50 dark:bg-emerald-950/50 p-2 text-xs text-emerald-800 dark:text-emerald-300">
                        {simSent}{" "}
                        <Link href="/preview/inbox" className="font-semibold underline">Ver en Bandeja</Link>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
