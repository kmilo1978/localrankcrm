"use client";

import { useState, useEffect } from "react";
import {
  Bell,
  ClipboardCopy,
  Edit3,
  GripVertical,
  Mail,
  MessageCircle,
  Plus,
  StickyNote,
  Tag,
  Trash2,
  User,
  X,
} from "lucide-react";
import { loadFromStorage, saveToStorage, generateId } from "@/lib/local-storage";
import { pushUndo } from "@/lib/undo-store";
import { PhoneCodeInput } from "@/components/phone-code-input";
import { MeetingRecorder } from "@/components/meeting-recorder";

type LeadNote = { id: string; content: string; createdAt: string };
type LeadReminder = { id: string; text: string; date: string; done: boolean };
type Temperature = "hot" | "warm" | "cold";

type Lead = {
  id: string;
  name: string;
  company: string;
  value: string;
  stageId: string;
  source?: string;
  temperature?: Temperature;
  whatsapp?: string;
  email?: string;
  assignee?: string;
  lostReason?: string;
  tags?: string[];
  notes?: LeadNote[];
  reminders?: LeadReminder[];
};

type Stage = {
  id: string;
  name: string;
  kind: "open" | "won" | "lost";
};

const SEED_STAGES: Stage[] = [
  { id: "s1", name: "Nuevo", kind: "open" },
  { id: "s2", name: "Contactado", kind: "open" },
  { id: "s3", name: "Propuesta", kind: "open" },
  { id: "s4", name: "Negociación", kind: "open" },
  { id: "s5", name: "Ganado", kind: "won" },
  { id: "s6", name: "Perdido", kind: "lost" },
];

const SEED_LEADS: Lead[] = [
  { id: "l1", name: "Carlos Ruiz", company: "TechCorp", value: "$85,000", stageId: "s4", temperature: "hot", source: "Referido" },
  { id: "l2", name: "María García", company: "LogiNext", value: "$32,000", stageId: "s3", temperature: "warm", source: "Web" },
  { id: "l3", name: "Roberto Méndez", company: "MediaGroup", value: "$45,000", stageId: "s2", temperature: "warm", source: "WhatsApp" },
  { id: "l4", name: "Ana Torres", company: "InnovateLab", value: "$28,000", stageId: "s1", temperature: "cold", source: "Instagram" },
  { id: "l5", name: "Lucía Vega", company: "FinServ", value: "$55,000", stageId: "s1", temperature: "hot", source: "Google Ads" },
  { id: "l6", name: "Diego Morales", company: "TechCorp", value: "$12,000", stageId: "s5", temperature: "hot", source: "Tarjeta QR" },
];

const LEAD_SOURCES = [
  "WhatsApp",
  "Tarjeta QR",
  "NFC",
  "OCR",
  "Google Ads",
  "Instagram",
  "Facebook",
  "LinkedIn",
  "Referido",
  "Web",
  "Llamada en frío",
  "Otro",
];

const TEMP_META: Record<Temperature, { label: string; badge: string; dot: string }> = {
  hot: { label: "Caliente", badge: "bg-red-100 text-red-800 border-red-200", dot: "bg-red-500" },
  warm: { label: "Tibio", badge: "bg-amber-100 text-amber-800 border-amber-200", dot: "bg-amber-500" },
  cold: { label: "Frío", badge: "bg-sky-100 text-sky-800 border-sky-200", dot: "bg-sky-500" },
};

const STAGE_COLORS: Record<string, string> = {
  open: "border-t-blue-400",
  won: "border-t-green-400",
  lost: "border-t-red-400",
};

function getReminderStyle(rem: LeadReminder): { badge: string; status: string } {
  if (rem.done) {
    return { badge: "bg-emerald-100 text-emerald-800 border-emerald-200 line-through", status: "Hecho" };
  }
  const today = new Date().toISOString().split("T")[0]!;
  if (!rem.date) {
    return { badge: "bg-slate-100 text-slate-700 border-slate-200", status: "Sin fecha" };
  }
  if (rem.date < today) {
    return { badge: "bg-red-100 text-red-800 border-red-300 font-semibold", status: "Vencido" };
  }
  if (rem.date === today) {
    return { badge: "bg-amber-100 text-amber-900 border-amber-300 font-semibold", status: "Hoy" };
  }
  return { badge: "bg-blue-100 text-blue-800 border-blue-200", status: "Próximo" };
}

function getNextPendingReminder(lead: Lead): LeadReminder | null {
  const pending = (lead.reminders || []).filter((r) => !r.done);
  if (pending.length === 0) return null;
  return [...pending].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"))[0] || null;
}

export default function PipelinePreviewPage() {
  const [stages, setStages] = useState<Stage[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<{
    name: string;
    company: string;
    value: string;
    stageId: string;
    source: string;
    temperature: Temperature;
    whatsapp: string;
    email: string;
    assignee: string;
    tagsDraft: string;
  }>({
    name: "",
    company: "",
    value: "",
    stageId: "",
    source: "",
    temperature: "warm",
    whatsapp: "",
    email: "",
    assignee: "",
    tagsDraft: "",
  });

  const [dragging, setDragging] = useState<string | null>(null);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [editForm, setEditForm] = useState<{
    name: string;
    company: string;
    value: string;
    stageId: string;
    source: string;
    temperature: Temperature | "";
    whatsapp: string;
    email: string;
    assignee: string;
    lostReason: string;
    tagsDraft: string;
  }>({
    name: "",
    company: "",
    value: "",
    stageId: "",
    source: "",
    temperature: "",
    whatsapp: "",
    email: "",
    assignee: "",
    lostReason: "",
    tagsDraft: "",
  });

  const [newNoteText, setNewNoteText] = useState("");
  const [newRemText, setNewRemText] = useState("");
  const [newRemDate, setNewRemDate] = useState("");
  const [toast, setToast] = useState("");
  const [expandedStages, setExpandedStages] = useState<Set<string>>(new Set());
  const LEADS_PER_STAGE = 10;

  useEffect(() => {
    setStages(loadFromStorage("pipeline_stages", SEED_STAGES));
    setLeads(loadFromStorage("pipeline_leads", SEED_LEADS));
  }, []);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2500);
  }

  function saveLeads(u: Lead[]) {
    setLeads(u);
    saveToStorage("pipeline_leads", u);
  }

  function saveStages(u: Stage[]) {
    setStages(u);
    saveToStorage("pipeline_stages", u);
  }

  function handleAddLead() {
    if (!form.name.trim()) return;
    const stageId = form.stageId || stages[0]?.id || "";
    const tags = form.tagsDraft
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const created: Lead = {
      id: generateId(),
      name: form.name.trim(),
      company: form.company.trim(),
      value: form.value.trim() || "$0",
      stageId,
      source: form.source || undefined,
      temperature: form.temperature,
      whatsapp: form.whatsapp.trim() || undefined,
      email: form.email.trim() || undefined,
      assignee: form.assignee.trim() || undefined,
      tags,
      notes: [],
      reminders: [],
    };
    saveLeads([created, ...leads]);
    setForm({
      name: "",
      company: "",
      value: "",
      stageId: "",
      source: "",
      temperature: "warm",
      whatsapp: "",
      email: "",
      assignee: "",
      tagsDraft: "",
    });
    setShowForm(false);
    notify("Lead creado");
  }

  function handleDeleteLead(id: string) {
    const deleted = leads.find((l) => l.id === id);
    if (deleted) {
      const snapshot = [...leads];
      pushUndo({ label: `Lead eliminado: "${deleted.name}"`, undo: () => saveLeads(snapshot) });
    }
    saveLeads(leads.filter((l) => l.id !== id));
    if (editingLead?.id === id) setEditingLead(null);
  }

  function moveLead(leadId: string, toStageId: string) {
    saveLeads(leads.map((l) => (l.id === leadId ? { ...l, stageId: toStageId } : l)));
  }

  function openEditLead(lead: Lead) {
    setEditingLead(lead);
    setEditForm({
      name: lead.name,
      company: lead.company || "",
      value: lead.value || "$0",
      stageId: lead.stageId,
      source: lead.source || "",
      temperature: lead.temperature || "",
      whatsapp: lead.whatsapp || "",
      email: lead.email || "",
      assignee: lead.assignee || "",
      lostReason: lead.lostReason || "",
      tagsDraft: (lead.tags || []).join(", "),
    });
    setNewNoteText("");
    setNewRemText("");
    setNewRemDate(new Date().toISOString().split("T")[0]!);
  }

  function handleUpdateLead() {
    if (!editingLead || !editForm.name.trim()) return;
    const tags = editForm.tagsDraft
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const updatedLead: Lead = {
      ...editingLead,
      name: editForm.name.trim(),
      company: editForm.company.trim(),
      value: editForm.value.trim() || "$0",
      stageId: editForm.stageId,
      source: editForm.source || undefined,
      temperature: editForm.temperature || undefined,
      whatsapp: editForm.whatsapp.trim() || undefined,
      email: editForm.email.trim() || undefined,
      assignee: editForm.assignee.trim() || undefined,
      lostReason: editForm.lostReason.trim() || undefined,
      tags,
    };
    saveLeads(leads.map((l) => (l.id === editingLead.id ? updatedLead : l)));
    setEditingLead(null);
    notify("Lead actualizado");
  }

  function addLeadNote() {
    if (!editingLead || !newNoteText.trim()) return;
    const note: LeadNote = {
      id: generateId(),
      content: newNoteText.trim(),
      createdAt: new Date().toISOString().split("T")[0]!,
    };
    const nextLead = { ...editingLead, notes: [note, ...(editingLead.notes || [])] };
    setEditingLead(nextLead);
    saveLeads(leads.map((l) => (l.id === editingLead.id ? nextLead : l)));
    setNewNoteText("");
    notify("Nota agregada");
  }

  function deleteLeadNote(noteId: string) {
    if (!editingLead) return;
    const nextLead = { ...editingLead, notes: (editingLead.notes || []).filter((n) => n.id !== noteId) };
    setEditingLead(nextLead);
    saveLeads(leads.map((l) => (l.id === editingLead.id ? nextLead : l)));
  }

  function addLeadReminder() {
    if (!editingLead || !newRemText.trim()) return;
    const rem: LeadReminder = {
      id: generateId(),
      text: newRemText.trim(),
      date: newRemDate || new Date().toISOString().split("T")[0]!,
      done: false,
    };
    const nextLead = { ...editingLead, reminders: [rem, ...(editingLead.reminders || [])] };
    setEditingLead(nextLead);
    saveLeads(leads.map((l) => (l.id === editingLead.id ? nextLead : l)));
    setNewRemText("");
    notify("Recordatorio agregado");
  }

  function toggleLeadReminder(remId: string) {
    if (!editingLead) return;
    const nextLead = {
      ...editingLead,
      reminders: (editingLead.reminders || []).map((r) => (r.id === remId ? { ...r, done: !r.done } : r)),
    };
    setEditingLead(nextLead);
    saveLeads(leads.map((l) => (l.id === editingLead.id ? nextLead : l)));
  }

  function deleteLeadReminder(remId: string) {
    if (!editingLead) return;
    const nextLead = {
      ...editingLead,
      reminders: (editingLead.reminders || []).filter((r) => r.id !== remId),
    };
    setEditingLead(nextLead);
    saveLeads(leads.map((l) => (l.id === editingLead.id ? nextLead : l)));
  }

  function duplicateLead(lead: Lead) {
    const copy: Lead = { ...lead, id: generateId(), name: `${lead.name} (copia)` };
    saveLeads([copy, ...leads]);
    notify("Lead duplicado");
  }

  function copyLead(lead: Lead) {
    const stage = stages.find((s) => s.id === lead.stageId);
    navigator.clipboard.writeText(JSON.stringify({ ...lead, stageName: stage?.name }, null, 2));
    notify("Lead copiado al portapapeles");
  }

  function handleDragStart(leadId: string) {
    setDragging(leadId);
  }
  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
  }
  function handleDrop(stageId: string) {
    if (dragging) {
      moveLead(dragging, stageId);
      setDragging(null);
    }
  }

  const totalValue = leads.reduce((sum, l) => {
    const num = parseInt((l.value || "").replace(/[^0-9]/g, ""), 10);
    return sum + (isNaN(num) ? 0 : num);
  }, 0);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 md:px-6 py-3 md:py-4">
        <div>
          <h2 className="font-semibold">Pipeline</h2>
          <p className="text-xs text-muted-foreground">
            {leads.length} leads · Total: ${totalValue.toLocaleString()}
          </p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover transition-colors"
        >
          <Plus className="h-4 w-4" /> Nuevo lead
        </button>
      </header>

      {showForm && (
        <div className="border-b bg-muted/30 px-4 md:px-6 py-4 space-y-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Nombre *"
              className="rounded-md border bg-background px-3 py-2 text-sm"
            />
            <input
              value={form.company}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
              placeholder="Empresa"
              className="rounded-md border bg-background px-3 py-2 text-sm"
            />
            <input
              value={form.value}
              onChange={(e) => setForm({ ...form, value: e.target.value })}
              placeholder="Valor ($)"
              className="rounded-md border bg-background px-3 py-2 text-sm"
            />
            <select
              value={form.stageId}
              onChange={(e) => setForm({ ...form, stageId: e.target.value })}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            >
              {stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={form.source}
              onChange={(e) => setForm({ ...form, source: e.target.value })}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            >
              <option value="">Fuente del lead...</option>
              {LEAD_SOURCES.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>
            <select
              value={form.temperature}
              onChange={(e) => setForm({ ...form, temperature: e.target.value as Temperature })}
              className="rounded-md border bg-background px-3 py-2 text-sm"
            >
              <option value="hot">🔥 Caliente</option>
              <option value="warm">🌤️ Tibio</option>
              <option value="cold">❄️ Frío</option>
            </select>
            <input
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="Correo electrónico"
              type="email"
              className="rounded-md border bg-background px-3 py-2 text-sm"
            />
            <input
              value={form.assignee}
              onChange={(e) => setForm({ ...form, assignee: e.target.value })}
              placeholder="Asesor asignado"
              className="rounded-md border bg-background px-3 py-2 text-sm"
            />
            <div className="sm:col-span-2">
              <PhoneCodeInput
                value={form.whatsapp}
                onChange={(val) => setForm({ ...form, whatsapp: val })}
                placeholder="WhatsApp"
                digitsOnly
              />
            </div>
            <input
              value={form.tagsDraft}
              onChange={(e) => setForm({ ...form, tagsDraft: e.target.value })}
              placeholder="Etiquetas (separadas por coma)"
              className="sm:col-span-2 rounded-md border bg-background px-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleAddLead}
              className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover"
            >
              Guardar lead
            </button>
            <button
              onClick={() => setShowForm(false)}
              className="rounded-md border bg-background px-4 py-2 text-sm"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Kanban */}
      <div className="flex flex-1 gap-3 overflow-x-auto p-3 md:p-4 pb-24 md:pb-4">
        {stages.map((stage) => {
          const stageLeads = leads.filter((l) => l.stageId === stage.id);
          const stageTotal = stageLeads.reduce((s, l) => {
            const n = parseInt((l.value || "").replace(/[^0-9]/g, ""), 10);
            return s + (isNaN(n) ? 0 : n);
          }, 0);
          return (
            <div
              key={stage.id}
              onDragOver={handleDragOver}
              onDrop={() => handleDrop(stage.id)}
              className={`flex w-72 shrink-0 flex-col rounded-lg border border-t-4 bg-gray-50/60 ${STAGE_COLORS[stage.kind] || ""}`}
            >
              <div className="flex items-center justify-between px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold">{stage.name}</h3>
                  <span className="rounded-full bg-gray-200 px-1.5 py-0.5 text-xs font-medium">
                    {stageLeads.length}
                  </span>
                </div>
                <span className="text-xs font-medium text-muted-foreground">
                  ${stageTotal.toLocaleString()}
                </span>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto px-2 pb-2">
                {(() => {
                  const isExp = expandedStages.has(stage.id);
                  const visibleLeads = isExp ? stageLeads : stageLeads.slice(0, LEADS_PER_STAGE);
                  const hiddenCount = stageLeads.length - visibleLeads.length;
                  return (
                    <>
                      {visibleLeads.map((lead) => {
                        const nextRem = getNextPendingReminder(lead);
                        const remStyle = nextRem ? getReminderStyle(nextRem) : null;
                        const tempMeta = lead.temperature ? TEMP_META[lead.temperature] : null;
                        const waDigits = (lead.whatsapp || "").replace(/\D/g, "");
                        return (
                          <div
                            key={lead.id}
                            draggable
                            onDragStart={() => handleDragStart(lead.id)}
                            onClick={() => openEditLead(lead)}
                            className={`group cursor-pointer rounded-md border bg-white p-3 shadow-sm transition-shadow hover:shadow-md space-y-2 ${
                              dragging === lead.id ? "opacity-50" : ""
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 items-start gap-1.5">
                                <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/40" />
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold">{lead.name}</p>
                                  {lead.company && (
                                    <p className="truncate text-xs text-muted-foreground">{lead.company}</p>
                                  )}
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-0.5">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditLead(lead);
                                  }}
                                  className="rounded p-1 hover:bg-blue-50 text-muted-foreground hover:text-brand"
                                  title="Editar"
                                >
                                  <Edit3 className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    duplicateLead(lead);
                                  }}
                                  className="rounded p-1 hover:bg-gray-100 text-muted-foreground"
                                  title="Duplicar"
                                >
                                  <ClipboardCopy className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteLead(lead.id);
                                  }}
                                  className="rounded p-1 hover:bg-red-50 text-muted-foreground hover:text-red-500"
                                  title="Eliminar"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>

                            {/* Badges row */}
                            <div className="flex flex-wrap items-center gap-1">
                              {tempMeta && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${tempMeta.badge}`}
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full ${tempMeta.dot}`} />
                                  {tempMeta.label}
                                </span>
                              )}
                              {lead.source && (
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                                  {lead.source}
                                </span>
                              )}
                              {(lead.tags || []).slice(0, 3).map((t) => (
                                <span
                                  key={t}
                                  className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-medium text-brand"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>

                            {/* Color-coded reminder */}
                            {nextRem && remStyle && (
                              <div
                                className={`flex items-center gap-1.5 rounded border px-2 py-1 text-[10px] ${remStyle.badge}`}
                              >
                                <Bell className="h-3 w-3 shrink-0" />
                                <span className="truncate flex-1">{nextRem.text}</span>
                                <span className="shrink-0">{nextRem.date || remStyle.status}</span>
                              </div>
                            )}

                            {/* Meta footer */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                              <span className="text-sm font-bold text-brand">{lead.value}</span>
                              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                                {lead.assignee && (
                                  <span className="inline-flex items-center gap-0.5 truncate max-w-[90px]">
                                    <User className="h-3 w-3" /> {lead.assignee}
                                  </span>
                                )}
                                {(lead.notes || []).length > 0 && (
                                  <span className="inline-flex items-center gap-0.5">
                                    <StickyNote className="h-3 w-3" /> {lead.notes?.length}
                                  </span>
                                )}
                                {waDigits && (
                                  <a
                                    href={`https://wa.me/${waDigits}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800 hover:bg-emerald-200"
                                    title="Abrir WhatsApp"
                                  >
                                    <MessageCircle className="h-3 w-3" /> WA
                                  </a>
                                )}
                              </div>
                            </div>

                            {stage.kind === "lost" && lead.lostReason && (
                              <p className="rounded bg-red-50 px-2 py-1 text-[10px] text-red-800">
                                <strong>Motivo:</strong> {lead.lostReason}
                              </p>
                            )}
                          </div>
                        );
                      })}
                      {hiddenCount > 0 && (
                        <button
                          onClick={() => setExpandedStages((p) => new Set([...p, stage.id]))}
                          className="w-full rounded border border-dashed py-1.5 text-[10px] font-medium text-brand hover:bg-brand/5"
                        >
                          Ver {hiddenCount} más...
                        </button>
                      )}
                      {isExp && stageLeads.length > LEADS_PER_STAGE && (
                        <button
                          onClick={() =>
                            setExpandedStages((p) => {
                              const n = new Set(p);
                              n.delete(stage.id);
                              return n;
                            })
                          }
                          className="w-full rounded py-1 text-[10px] text-muted-foreground hover:bg-gray-100"
                        >
                          Mostrar menos
                        </button>
                      )}
                    </>
                  );
                })()}
                {stageLeads.length === 0 && (
                  <div className="flex h-20 items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
                    Arrastra leads aquí
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <button
          onClick={() => {
            const name = prompt("Nombre de la nueva etapa:");
            if (name?.trim()) {
              saveStages([...stages, { id: generateId(), name: name.trim(), kind: "open" }]);
            }
          }}
          className="flex h-12 w-56 shrink-0 items-center justify-center gap-2 rounded-lg border border-dashed text-xs font-medium text-muted-foreground hover:bg-gray-50 hover:text-foreground transition-colors"
        >
          + Agregar etapa
        </button>
      </div>

      {/* Edit Lead Modal */}
      {editingLead && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 md:p-4"
          onClick={() => setEditingLead(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-5 md:p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold">Editar lead: {editingLead.name}</h3>
              <button onClick={() => setEditingLead(null)} className="rounded p-1 hover:bg-gray-100">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Core fields */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Nombre *</label>
                <input
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Empresa</label>
                <input
                  value={editForm.company}
                  onChange={(e) => setEditForm({ ...editForm, company: e.target.value })}
                  className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Valor</label>
                <input
                  value={editForm.value}
                  onChange={(e) => setEditForm({ ...editForm, value: e.target.value })}
                  className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Etapa</label>
                <select
                  value={editForm.stageId}
                  onChange={(e) => setEditForm({ ...editForm, stageId: e.target.value })}
                  className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
                >
                  {stages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Fuente del lead</label>
                <select
                  value={editForm.source}
                  onChange={(e) => setEditForm({ ...editForm, source: e.target.value })}
                  className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
                >
                  <option value="">Sin especificar</option>
                  {LEAD_SOURCES.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Temperatura</label>
                <select
                  value={editForm.temperature}
                  onChange={(e) => setEditForm({ ...editForm, temperature: e.target.value as Temperature | "" })}
                  className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
                >
                  <option value="">Sin clasificar</option>
                  <option value="hot">🔥 Caliente</option>
                  <option value="warm">🌤️ Tibio</option>
                  <option value="cold">❄️ Frío</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-muted-foreground">WhatsApp</label>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <PhoneCodeInput
                    value={editForm.whatsapp}
                    onChange={(val) => setEditForm({ ...editForm, whatsapp: val })}
                    placeholder="300 000 0000"
                    digitsOnly
                    className="flex-1 min-w-[220px]"
                  />
                  {editForm.whatsapp.replace(/\D/g, "") && (
                    <a
                      href={`https://wa.me/${editForm.whatsapp.replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> Abrir chat
                    </a>
                  )}
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <Mail className="h-3 w-3" /> Correo electrónico
                </label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  placeholder="cliente@empresa.com"
                  className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <User className="h-3 w-3" /> Asesor asignado
                </label>
                <input
                  value={editForm.assignee}
                  onChange={(e) => setEditForm({ ...editForm, assignee: e.target.value })}
                  placeholder="Nombre del asesor"
                  className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <Tag className="h-3 w-3" /> Etiquetas (separadas por coma)
                </label>
                <input
                  value={editForm.tagsDraft}
                  onChange={(e) => setEditForm({ ...editForm, tagsDraft: e.target.value })}
                  placeholder="VIP, Medellín, Propuesta urgente"
                  className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-muted-foreground">
                  Motivo de pérdida (si se perdió la oportunidad)
                </label>
                <input
                  value={editForm.lostReason}
                  onChange={(e) => setEditForm({ ...editForm, lostReason: e.target.value })}
                  placeholder="Ej: Precio, eligió otro proveedor, sin presupuesto..."
                  className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Reminders with color status */}
            <div className="rounded-lg border bg-slate-50/70 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-700">
                  <Bell className="h-3.5 w-3.5" /> Recordatorios con fecha
                </h4>
                <div className="flex flex-wrap gap-1.5 text-[10px]">
                  <span className="rounded bg-red-100 px-1.5 py-0.5 text-red-800">Rojo: vencido</span>
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">Amarillo: hoy</span>
                  <span className="rounded bg-blue-100 px-1.5 py-0.5 text-blue-800">Azul: próximo</span>
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">Verde: hecho</span>
                </div>
              </div>
              <div className="space-y-1.5">
                {(editingLead.reminders || []).map((rem) => {
                  const st = getReminderStyle(rem);
                  return (
                    <div
                      key={rem.id}
                      className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs ${st.badge}`}
                    >
                      <input
                        type="checkbox"
                        checked={rem.done}
                        onChange={() => toggleLeadReminder(rem.id)}
                        className="h-3.5 w-3.5 shrink-0"
                      />
                      <span className="flex-1 min-w-0 truncate">{rem.text}</span>
                      <span className="shrink-0 text-[10px]">{rem.date} · {st.status}</span>
                      <button
                        type="button"
                        onClick={() => deleteLeadReminder(rem.id)}
                        className="rounded p-0.5 hover:bg-black/10"
                        title="Eliminar recordatorio"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  value={newRemText}
                  onChange={(e) => setNewRemText(e.target.value)}
                  placeholder="Nuevo recordatorio (ej: Llamar para confirmar)..."
                  className="min-w-[180px] flex-1 rounded-md border bg-white px-3 py-1.5 text-xs"
                />
                <input
                  type="date"
                  value={newRemDate}
                  onChange={(e) => setNewRemDate(e.target.value)}
                  className="rounded-md border bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={addLeadReminder}
                  className="rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
                >
                  + Agregar
                </button>
              </div>
            </div>

            {/* Live meeting recorder + Audio upload (Gemini AI) */}
            <MeetingRecorder
              contactName={editingLead.name}
              companyName={editingLead.company}
              saveLabel="Guardar en este lead"
              onSaveSummary={(formattedNote) => {
                const note: LeadNote = {
                  id: generateId(),
                  content: formattedNote,
                  createdAt: new Date().toISOString().split("T")[0]!,
                };
                const nextLead = { ...editingLead, notes: [note, ...(editingLead.notes || [])] };
                setEditingLead(nextLead);
                saveLeads(leads.map((l) => (l.id === editingLead.id ? nextLead : l)));
                notify("Resumen de reunión guardado en este lead");
              }}
            />

            {/* Notes */}
            <div className="rounded-lg border bg-slate-50/70 p-4 space-y-2.5">
              <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-700">
                <StickyNote className="h-3.5 w-3.5" /> Notas ({(editingLead.notes || []).length})
              </h4>
              <div className="max-h-40 space-y-1.5 overflow-y-auto">
                {(editingLead.notes || []).map((n) => (
                  <div key={n.id} className="flex items-start gap-2 rounded-md border bg-white px-3 py-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="whitespace-pre-wrap break-words">{n.content}</p>
                      <span className="text-[10px] text-muted-foreground">{n.createdAt}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteLeadNote(n.id)}
                      className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-red-600"
                      title="Eliminar nota"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addLeadNote();
                    }
                  }}
                  placeholder="Agregar nota sobre este lead..."
                  className="flex-1 rounded-md border bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={addLeadNote}
                  className="rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
                >
                  + Nota
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 border-t pt-3">
              <button
                onClick={handleUpdateLead}
                className="flex-1 rounded-md bg-brand py-2 text-sm font-semibold text-white hover:bg-brand-hover"
              >
                Guardar cambios
              </button>
              <button
                onClick={() => duplicateLead(editingLead)}
                className="rounded-md border px-3 py-2 text-xs font-medium hover:bg-gray-50"
              >
                Duplicar
              </button>
              <button
                onClick={() => copyLead(editingLead)}
                className="rounded-md border px-3 py-2 text-xs font-medium hover:bg-gray-50"
              >
                Copiar
              </button>
              <button
                onClick={() => handleDeleteLead(editingLead.id)}
                className="rounded-md border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-24 right-4 z-50 rounded-lg bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg md:bottom-4">
          {toast}
        </div>
      )}
    </div>
  );
}
