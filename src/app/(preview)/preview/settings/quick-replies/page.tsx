"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Clock,
  Image,
  Mic,
  Plus,
  RefreshCw,
  Send,
  Tag,
  Trash2,
  Users,
  Video,
  X,
  Zap,
} from "lucide-react";
import { saveToStorage, generateId } from "@/lib/local-storage";
import { loadTags, type CrmTag } from "@/lib/tags";
import {
  appendAuditLog,
  loadMacros,
  PRIORITY_META,
  STATUS_META,
  SUPPORT_AGENTS,
  SUPPORT_TEAMS,
  type ConversationPriority,
  type ConversationStatus,
  type MacroActions,
  type MacroReply,
} from "@/lib/support-store";

const CHANNELS = [
  { id: "whatsapp", label: "WhatsApp" },
  { id: "email", label: "Email" },
  { id: "both", label: "Todos" },
];
const DELAYS = ["Inmediato", "5 min", "15 min", "30 min", "1 hora", "2 horas", "4 horas", "Personalizado"];
const CATEGORIES = ["Ventas", "Soporte", "Seguimiento", "Onboarding", "Cobranza", "General"];

export default function QuickRepliesPage() {
  const [replies, setReplies] = useState<MacroReply[]>([]);
  const [crmTags, setCrmTags] = useState<CrmTag[]>([]);
  const [editing, setEditing] = useState<MacroReply | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");
  const [form, setForm] = useState({
    shortcut: "/",
    title: "",
    body: "",
    channel: "both" as MacroReply["channel"],
    category: "General",
  });

  useEffect(() => {
    setReplies(loadMacros());
    setCrmTags(loadTags());
  }, []);

  function save(u: MacroReply[], auditDetail?: string) {
    setReplies(u);
    saveToStorage("quick_replies", u);
    if (auditDetail) {
      appendAuditLog({
        type: "support",
        user: "Demo User",
        action: "Macro actualizada",
        detail: auditDetail,
        target: "Macros",
        status: "info",
      });
    }
  }

  function flash(msg: string) {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(""), 2200);
  }

  function create() {
    if (!form.title.trim()) return;
    const shortcut = form.shortcut.trim().startsWith("/") ? form.shortcut.trim() : `/${form.shortcut.trim()}`;
    const qr: MacroReply = {
      id: generateId(),
      shortcut: shortcut === "/" ? `/macro${replies.length + 1}` : shortcut,
      title: form.title.trim(),
      body: form.body,
      media: [],
      channel: form.channel,
      schedule: { enabled: false, delay: "Inmediato" },
      sequence: { enabled: false, steps: [] },
      roundRobin: { enabled: false, agents: [] },
      category: form.category,
      usageCount: 0,
      actions: {},
    };
    save([qr, ...replies], `Nueva macro ${qr.shortcut}: ${qr.title}`);
    setEditing(qr);
    setShowNew(false);
    setForm({ shortcut: "/", title: "", body: "", channel: "both", category: "General" });
    flash("Macro creada");
  }

  function update(u: MacroReply) {
    save(replies.map((r) => (r.id === u.id ? u : r)));
    setEditing(u);
  }

  function updateAction(patch: Partial<MacroActions>) {
    if (!editing) return;
    update({
      ...editing,
      actions: { ...(editing.actions || {}), ...patch },
    });
  }

  function toggleActionTag(tagName: string) {
    if (!editing) return;
    const current = editing.actions?.addTags || [];
    const next = current.includes(tagName) ? current.filter((t) => t !== tagName) : [...current, tagName];
    updateAction({ addTags: next });
  }

  function remove(id: string) {
    const target = replies.find((r) => r.id === id);
    save(
      replies.filter((r) => r.id !== id),
      target ? `Macro eliminada ${target.shortcut}` : undefined
    );
    if (editing?.id === id) setEditing(null);
  }

  return (
    <div className="mx-auto max-w-5xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Zap className="h-6 w-6 text-brand" />Macros & Respuestas Rápidas
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Un solo clic envía el mensaje y ejecuta acciones (estado, etiquetas, asignación, prioridad o posponer).
            Úsalas escribiendo <code className="rounded bg-muted px-1 py-0.5 text-xs">/</code> en la{" "}
            <Link href="/preview/inbox" className="text-brand hover:underline">Bandeja Unificada</Link>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {savedNotice && <span className="rounded-md bg-emerald-100 px-3 py-1.5 text-xs font-medium text-emerald-800">{savedNotice}</span>}
          <button
            onClick={() => setShowNew(true)}
            className="flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover"
          >
            <Plus className="h-4 w-4" />Nueva macro
          </button>
        </div>
      </div>

      {showNew && (
        <div className="rounded-lg border bg-card p-5 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              value={form.shortcut}
              onChange={(e) => setForm({ ...form, shortcut: e.target.value })}
              placeholder="/atajo"
              className="rounded-md border bg-background px-3 py-2 text-sm font-mono focus:border-brand focus:outline-none"
            />
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Título *"
              className="rounded-md border bg-background px-3 py-2 text-sm focus:border-brand focus:outline-none"
            />
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            >
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <textarea
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            placeholder="Cuerpo del mensaje (variables: {{nombre}}, {{agente}}, {{empresa}})..."
            rows={3}
            className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:border-brand focus:outline-none"
          />
          <div className="flex gap-2">
            <select
              value={form.channel}
              onChange={(e) => setForm({ ...form, channel: e.target.value as MacroReply["channel"] })}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            >
              {CHANNELS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <button onClick={create} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover">Crear</button>
            <button onClick={() => setShowNew(false)} className="rounded-md border px-3 py-2 text-sm hover:bg-muted">Cancelar</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Lista de macros */}
        <div className="lg:col-span-1 space-y-2 max-h-[650px] overflow-y-auto">
          {replies.length === 0 ? (
            <div className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
              Aún no tienes macros creadas. Pulsa &quot;Nueva macro&quot; para empezar.
            </div>
          ) : (
            replies.map((r) => {
              const actionCount =
                (r.actions?.setStatus ? 1 : 0) +
                (r.actions?.setPriority ? 1 : 0) +
                (r.actions?.assignTo ? 1 : 0) +
                (r.actions?.assignTeam ? 1 : 0) +
                (r.actions?.snoozeMinutes ? 1 : 0) +
                (r.actions?.addTags?.length || 0);
              return (
                <div
                  key={r.id}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setEditing(r); }}
                  onClick={() => setEditing(r)}
                  className={`rounded-lg border bg-card p-3 cursor-pointer hover:shadow-sm transition-shadow ${editing?.id === r.id ? "border-brand ring-1 ring-brand/30" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    <code className="text-xs font-mono text-brand">{r.shortcut}</code>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px]">{r.channel}</span>
                  </div>
                  <p className="text-sm font-medium mt-1">{r.title}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
                    <span>{r.category}</span>
                    {actionCount > 0 && (
                      <span className="rounded bg-brand/10 px-1.5 py-0.5 text-brand font-medium">
                        {actionCount} {actionCount > 1 ? "acciones" : "acción"}
                      </span>
                    )}
                    {r.roundRobin.enabled && <span>Round Robin</span>}
                    <span className="ml-auto">{r.usageCount} uso{r.usageCount === 1 ? "" : "s"}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Editor */}
        {editing ? (
          <div className="lg:col-span-2 rounded-lg border bg-card p-5 space-y-4 max-h-[650px] overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <input
                value={editing.title}
                onChange={(e) => update({ ...editing, title: e.target.value })}
                className="text-lg font-semibold border-0 bg-transparent p-0 focus:outline-none flex-1"
              />
              <button onClick={() => remove(editing.id)} className="rounded p-1.5 text-muted-foreground hover:bg-red-50 hover:text-red-600" aria-label="Eliminar macro">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-[11px] font-medium text-muted-foreground">Atajo</label>
                <input
                  value={editing.shortcut}
                  onChange={(e) => update({ ...editing, shortcut: e.target.value })}
                  className="w-full rounded border bg-background px-2 py-1.5 text-sm font-mono focus:border-brand focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-muted-foreground">Canal</label>
                <select
                  value={editing.channel}
                  onChange={(e) => update({ ...editing, channel: e.target.value as MacroReply["channel"] })}
                  className="w-full rounded border bg-background px-2 py-1.5 text-sm"
                >
                  {CHANNELS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-medium text-muted-foreground">Categoría</label>
                <select
                  value={editing.category}
                  onChange={(e) => update({ ...editing, category: e.target.value })}
                  className="w-full rounded border bg-background px-2 py-1.5 text-sm"
                >
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-medium text-muted-foreground">
                Mensaje (variables: <code>{"{{nombre}}"}</code>, <code>{"{{agente}}"}</code>, <code>{"{{empresa}}"}</code>)
              </label>
              <textarea
                value={editing.body}
                onChange={(e) => update({ ...editing, body: e.target.value })}
                rows={4}
                className="w-full rounded border bg-background px-3 py-2 text-sm focus:border-brand focus:outline-none"
              />
            </div>

            {/* Acciones automáticas de Macro en 1 clic */}
            <div className="rounded-lg border border-brand/30 bg-brand/5 p-4 space-y-3">
              <div>
                <h4 className="text-xs font-semibold flex items-center gap-1.5 text-brand">
                  <Zap className="h-3.5 w-3.5" />Acciones automáticas en 1 clic
                </h4>
                <p className="text-[11px] text-muted-foreground">
                  Al aplicar esta macro en un chat, también se ejecutarán estos cambios.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">Cambiar estado</label>
                  <select
                    value={editing.actions?.setStatus || ""}
                    onChange={(e) => updateAction({ setStatus: e.target.value as ConversationStatus | "" })}
                    className="w-full rounded border bg-background px-2 py-1.5 text-xs"
                  >
                    <option value="">No cambiar</option>
                    {Object.entries(STATUS_META).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">Cambiar prioridad</label>
                  <select
                    value={editing.actions?.setPriority || ""}
                    onChange={(e) => updateAction({ setPriority: e.target.value as ConversationPriority | "" })}
                    className="w-full rounded border bg-background px-2 py-1.5 text-xs"
                  >
                    <option value="">No cambiar</option>
                    {Object.entries(PRIORITY_META).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">Asignar agente</label>
                  <select
                    value={editing.actions?.assignTo || ""}
                    onChange={(e) => updateAction({ assignTo: e.target.value })}
                    className="w-full rounded border bg-background px-2 py-1.5 text-xs"
                  >
                    <option value="">No cambiar</option>
                    {SUPPORT_AGENTS.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-muted-foreground">Asignar equipo</label>
                  <select
                    value={editing.actions?.assignTeam || ""}
                    onChange={(e) => updateAction({ assignTeam: e.target.value })}
                    className="w-full rounded border bg-background px-2 py-1.5 text-xs"
                  >
                    <option value="">No cambiar</option>
                    {SUPPORT_TEAMS.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-[11px] font-medium text-muted-foreground">Posponer (Snooze)</label>
                <select
                  value={String(editing.actions?.snoozeMinutes || 0)}
                  onChange={(e) => updateAction({ snoozeMinutes: Number(e.target.value) || undefined })}
                  className="mt-1 w-full sm:w-56 rounded border bg-background px-2 py-1.5 text-xs"
                >
                  <option value="0">No posponer</option>
                  <option value="60">1 hora</option>
                  <option value="180">3 horas</option>
                  <option value="1440">24 horas (Mañana)</option>
                  <option value="10080">7 días</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1 mb-1.5">
                  <Tag className="h-3 w-3" />Añadir etiquetas (desde Etiquetas del CRM)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {crmTags.map((tag) => {
                    const selected = editing.actions?.addTags?.includes(tag.name);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => toggleActionTag(tag.name)}
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium border transition-colors ${selected ? "text-white border-transparent" : "bg-background hover:bg-muted"}`}
                        style={selected ? { backgroundColor: tag.color } : undefined}
                      >
                        {tag.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Adjuntos */}
            <div className="rounded border p-3">
              <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1 mb-2">Media adjunta</label>
              {editing.media.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-2">
                  {editing.media.map((m) => (
                    <span key={m.id} className="flex items-center gap-1 rounded bg-muted px-2 py-1 text-xs">
                      {m.type === "image" ? <Image className="h-3 w-3" /> : m.type === "video" ? <Video className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                      {m.name}
                      <button onClick={() => update({ ...editing, media: editing.media.filter((x) => x.id !== m.id) })} className="text-muted-foreground hover:text-red-500">
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button onClick={() => update({ ...editing, media: [...editing.media, { id: generateId(), type: "image", name: `img-${Date.now()}.jpg` }] })} className="flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-muted"><Image className="h-3 w-3" />Imagen</button>
                <button onClick={() => update({ ...editing, media: [...editing.media, { id: generateId(), type: "video", name: `video-${Date.now()}.mp4` }] })} className="flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-muted"><Video className="h-3 w-3" />Video</button>
                <button onClick={() => update({ ...editing, media: [...editing.media, { id: generateId(), type: "audio", name: `audio-${Date.now()}.ogg` }] })} className="flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-muted"><Mic className="h-3 w-3" />Audio</button>
              </div>
            </div>

            {/* Programación & Secuencia & Round Robin */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded border p-3">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" />Programar envío</label>
                  <label className="flex items-center gap-1 text-xs">
                    <input type="checkbox" checked={editing.schedule.enabled} onChange={(e) => update({ ...editing, schedule: { ...editing.schedule, enabled: e.target.checked } })} className="accent-[var(--accent)]" />
                    {editing.schedule.enabled ? "ON" : "OFF"}
                  </label>
                </div>
                {editing.schedule.enabled && (
                  <select value={editing.schedule.delay} onChange={(e) => update({ ...editing, schedule: { ...editing.schedule, delay: e.target.value } })} className="w-full rounded border bg-background px-2 py-1.5 text-xs">
                    {DELAYS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                )}
              </div>

              <div className="rounded border p-3">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1"><Users className="h-3 w-3" />Round Robin</label>
                  <label className="flex items-center gap-1 text-xs">
                    <input type="checkbox" checked={editing.roundRobin.enabled} onChange={(e) => update({ ...editing, roundRobin: { ...editing.roundRobin, enabled: e.target.checked } })} className="accent-[var(--accent)]" />
                    {editing.roundRobin.enabled ? "ON" : "OFF"}
                  </label>
                </div>
                {editing.roundRobin.enabled && (
                  <div className="flex flex-wrap gap-1">
                    {SUPPORT_AGENTS.map((a) => (
                      <button
                        key={a}
                        onClick={() => {
                          const agents = editing.roundRobin.agents.includes(a)
                            ? editing.roundRobin.agents.filter((x) => x !== a)
                            : [...editing.roundRobin.agents, a];
                          update({ ...editing, roundRobin: { ...editing.roundRobin, agents } });
                        }}
                        className={`rounded-full px-2 py-0.5 text-[11px] ${editing.roundRobin.agents.includes(a) ? "bg-brand text-white" : "border hover:bg-muted"}`}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded border p-3">
              <div className="flex items-center justify-between mb-2">
                <label className="text-[11px] font-medium text-muted-foreground flex items-center gap-1"><RefreshCw className="h-3 w-3" />Secuencia</label>
                <label className="flex items-center gap-1 text-xs">
                  <input type="checkbox" checked={editing.sequence.enabled} onChange={(e) => update({ ...editing, sequence: { ...editing.sequence, enabled: e.target.checked } })} className="accent-[var(--accent)]" />
                  {editing.sequence.enabled ? "ON" : "OFF"}
                </label>
              </div>
              {editing.sequence.enabled && (
                <div className="space-y-1.5">
                  {editing.sequence.steps.map((s, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs">
                      <span className="rounded-full bg-brand/10 text-brand h-5 w-5 flex items-center justify-center text-[10px] font-bold">{i + 1}</span>
                      <span className="flex-1">{s}</span>
                      <button onClick={() => update({ ...editing, sequence: { ...editing.sequence, steps: editing.sequence.steps.filter((_, idx) => idx !== i) } })} className="text-muted-foreground hover:text-red-500">
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  <div className="flex gap-1 mt-1">
                    <input
                      id="new-step"
                      placeholder="Nuevo paso..."
                      className="flex-1 rounded border bg-background px-2 py-1 text-xs focus:border-brand focus:outline-none"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const inp = e.target as HTMLInputElement;
                          if (inp.value.trim()) {
                            update({ ...editing, sequence: { ...editing.sequence, steps: [...editing.sequence.steps, inp.value.trim()] } });
                            inp.value = "";
                          }
                        }
                      }}
                    />
                    <button
                      onClick={() => {
                        const inp = document.getElementById("new-step") as HTMLInputElement | null;
                        if (inp?.value.trim()) {
                          update({ ...editing, sequence: { ...editing.sequence, steps: [...editing.sequence.steps, inp.value.trim()] } });
                          inp.value = "";
                        }
                      }}
                      className="rounded bg-brand px-2 py-1 text-xs text-white"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => {
                save(replies, `Guardada macro ${editing.shortcut}: ${editing.title}`);
                flash("Cambios guardados");
              }}
              className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover"
            >
              <Send className="inline h-3.5 w-3.5 mr-1.5" />Guardar cambios
            </button>
          </div>
        ) : (
          <div className="lg:col-span-2 flex items-center justify-center rounded-lg border bg-card p-8">
            <p className="text-sm text-muted-foreground">Selecciona una macro para editar sus textos y acciones.</p>
          </div>
        )}
      </div>
    </div>
  );
}
