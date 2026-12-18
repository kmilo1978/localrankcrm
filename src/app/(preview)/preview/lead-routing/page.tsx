"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { GitBranch, Plus, Trash2 } from "lucide-react";
import { saveToStorage, generateId } from "@/lib/local-storage";
import {
  appendAuditLog,
  loadRoutingRules,
  SUPPORT_AGENTS,
  SUPPORT_TEAMS,
  type RoutingRule,
} from "@/lib/support-store";

const FIELDS = ["canal", "prioridad", "etiqueta", "fuente", "ciudad", "industria", "lead_score", "idioma", "país"];
const METHODS = [
  { id: "specific", label: "Agente específico" },
  { id: "round_robin", label: "Round Robin (por turno)" },
  { id: "least_loaded", label: "Menos cargado (por capacidad)" },
];

export default function LeadRoutingPage() {
  const [rules, setRules] = useState<RoutingRule[]>([]);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({
    name: "",
    field: FIELDS[0]!,
    condition: "es igual a",
    value: "",
    assignTo: "Equipo completo",
    team: "Soporte",
    maxActivePerAgent: 8,
    method: "round_robin" as RoutingRule["method"],
  });

  useEffect(() => {
    setRules(loadRoutingRules());
  }, []);

  function save(u: RoutingRule[]) {
    setRules(u);
    saveToStorage("lead_routing", u);
  }

  function create() {
    if (!form.name.trim()) return;
    const rule: RoutingRule = {
      id: generateId(),
      name: form.name.trim(),
      field: form.field,
      condition: form.condition,
      value: form.value.trim(),
      assignTo: form.assignTo,
      team: form.team,
      maxActivePerAgent: form.method === "least_loaded" ? Math.max(1, form.maxActivePerAgent) : undefined,
      method: form.method,
      active: true,
      assigned: 0,
    };
    save([rule, ...rules]);
    appendAuditLog({
      type: "workflow",
      user: "Demo User",
      action: "Regla de asignación creada",
      detail: `${rule.name} (${rule.method})`,
      target: "Lead Routing",
      status: "info",
    });
    setForm({ name: "", field: FIELDS[0]!, condition: "es igual a", value: "", assignTo: "Equipo completo", team: "Soporte", maxActivePerAgent: 8, method: "round_robin" });
    setShowNew(false);
  }

  function toggle(id: string) {
    save(rules.map((r) => (r.id === id ? { ...r, active: !r.active } : r)));
  }

  function remove(id: string) {
    save(rules.filter((r) => r.id !== id));
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <GitBranch className="h-6 w-6 text-brand" />Asignación Automática (Lead Routing)
            </h1>
            <p className="text-sm text-muted-foreground">
              Se ejecuta automáticamente al crear chats o recibir mensajes desde el Widget Web, y desde el botón{" "}
              <strong>Auto-asignar</strong> en la{" "}
              <Link href="/preview/inbox" className="text-brand hover:underline">Bandeja Unificada</Link>.
            </p>
          </div>
          <button onClick={() => setShowNew(true)} className="flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover">
            <Plus className="h-4 w-4" />Nueva regla
          </button>
        </div>

        {showNew && (
          <div className="mb-4 rounded-lg border bg-card p-5 space-y-3">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nombre de la regla *" className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:border-brand focus:outline-none" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select value={form.field} onChange={(e) => setForm({ ...form, field: e.target.value })} className="rounded-md border bg-background px-3 py-2 text-sm">{FIELDS.map((f) => <option key={f} value={f}>{f}</option>)}</select>
              <select value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })} className="rounded-md border bg-background px-3 py-2 text-sm">
                <option>es igual a</option>
                <option>contiene</option>
                <option>mayor que</option>
                <option>menor que</option>
              </select>
              <input value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} placeholder="Valor (ej: webchat, whatsapp, urgent)" className="rounded-md border bg-background px-3 py-2 text-sm focus:border-brand focus:outline-none" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-medium">Método</label>
                <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value as RoutingRule["method"] })} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                  {METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium">Asignar a</label>
                <select value={form.assignTo} onChange={(e) => setForm({ ...form, assignTo: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                  <option value="Equipo completo">Equipo completo</option>
                  {SUPPORT_AGENTS.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium">Equipo</label>
                <select value={form.team} onChange={(e) => setForm({ ...form, team: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                  {SUPPORT_TEAMS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>
            {form.method === "least_loaded" && (
              <div>
                <label className="text-xs font-medium">Máximo de chats activos por agente</label>
                <input type="number" min={1} max={100} value={form.maxActivePerAgent} onChange={(e) => setForm({ ...form, maxActivePerAgent: Number(e.target.value) })} className="mt-1 w-32 rounded-md border bg-background px-3 py-1.5 text-sm" />
              </div>
            )}
            <div className="flex gap-2">
              <button onClick={create} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover">Crear</button>
              <button onClick={() => setShowNew(false)} className="rounded-md border px-4 py-2 text-sm hover:bg-muted">Cancelar</button>
            </div>
          </div>
        )}

        <div className="space-y-3">
          {rules.length === 0 ? (
            <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
              Sin reglas configuradas. Crea una para asignar automáticamente conversaciones entrantes.
            </div>
          ) : (
            rules.map((rule) => (
              <div key={rule.id} className={`rounded-lg border bg-card p-4 ${rule.active ? "" : "opacity-60"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <GitBranch className="h-4 w-4 text-brand" />
                    <span className="text-sm font-semibold">{rule.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground">{rule.assigned} asignados</span>
                    <button onClick={() => toggle(rule.id)} className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${rule.active ? "bg-emerald-100 text-emerald-800" : "bg-muted text-muted-foreground"}`}>{rule.active ? "ON" : "OFF"}</button>
                    <button onClick={() => remove(rule.id)} className="text-muted-foreground hover:text-red-500" aria-label="Eliminar regla"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="rounded bg-muted px-2 py-0.5">Si <strong>{rule.field}</strong> {rule.condition} <strong>{rule.value || "cualquiera"}</strong></span>
                  <span>-&gt;</span>
                  <span className="rounded bg-brand/10 px-2 py-0.5 text-brand font-medium">
                    {rule.method === "round_robin" ? "Round Robin" : rule.method === "least_loaded" ? `Menos cargado${rule.maxActivePerAgent ? ` (máx ${rule.maxActivePerAgent})` : ""}` : rule.assignTo}
                  </span>
                  {rule.team && <span className="rounded border px-2 py-0.5 text-[11px]">Equipo: {rule.team}</span>}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
