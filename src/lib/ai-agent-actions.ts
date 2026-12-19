/**
 * Acciones reales que el Asistente IA puede ejecutar dentro de LocalRank CRM
 * para guardar datos, actualizar conversaciones, configurar soporte o abrir pantallas.
 */

import { generateId, loadFromStorage, saveToStorage } from "@/lib/local-storage";
import { createTag, loadTags } from "@/lib/tags";
import {
  appendAuditLog,
  loadHelpArticles,
  loadMacros,
  loadRoutingRules,
  loadSlaPolicies,
  normalizeConversation,
  saveHelpArticles,
  saveSlaPolicies,
  STATUS_META,
  type ConversationPriority,
  type ConversationStatus,
  type HelpArticle,
  type MacroReply,
  type RoutingRule,
  type SupportConversation,
} from "@/lib/support-store";

export type AgentActionResult = {
  message: string;
  navigateTo?: string;
  navigateLabel?: string;
};

const ALLOWED_ROUTES: Record<string, { path: string; label: string }> = {
  dashboard: { path: "/dashboard", label: "Dashboard" },
  inbox: { path: "/inbox", label: "Bandeja Unificada" },
  omnichannel: { path: "/omnichannel", label: "Resumen por Canal" },
  macros: { path: "/settings/quick-replies", label: "Macros & Resp." },
  "quick-replies": { path: "/settings/quick-replies", label: "Macros & Resp." },
  "support-settings": { path: "/support-settings", label: "SLA & CSAT" },
  sla: { path: "/support-settings", label: "SLA & CSAT" },
  csat: { path: "/support-settings", label: "SLA & CSAT" },
  widget: { path: "/support-settings", label: "Widget Chat en Vivo" },
  "help-center": { path: "/help-center", label: "Centro de Ayuda" },
  routing: { path: "/lead-routing", label: "Asignación Automática" },
  "lead-routing": { path: "/lead-routing", label: "Asignación Automática" },
  audit: { path: "/audit", label: "Auditoría" },
  labels: { path: "/labels", label: "Etiquetas" },
  integrations: { path: "/settings/integrations", label: "Integraciones / Lety.ai" },
  lety: { path: "/settings/integrations", label: "Integraciones / Lety.ai" },
  contacts: { path: "/contacts", label: "Contactos" },
  companies: { path: "/companies", label: "Compañías" },
  pipeline: { path: "/pipeline", label: "Pipeline" },
  tasks: { path: "/tasks", label: "Tareas" },
  notes: { path: "/notes", label: "Notas" },
  reminders: { path: "/reminders", label: "Recordatorios" },
  calendar: { path: "/calendar", label: "Calendario" },
  networking: { path: "/networking", label: "Tarjetas y QR" },
  tarjetas: { path: "/networking", label: "Tarjetas y QR" },
  qr: { path: "/networking", label: "Tarjetas y QR" },
  nfc: { path: "/networking", label: "Tarjetas y QR" },
  eventos: { path: "/networking", label: "Eventos y ROI" },
  proposals: { path: "/proposals", label: "Propuestas" },
  projects: { path: "/projects", label: "Proyectos" },
  cartera: { path: "/cartera", label: "Cartera" },
  subscriptions: { path: "/subscriptions", label: "Suscripciones" },
  ocr: { path: "/ocr", label: "OCR" },
  "cold-contacts": { path: "/cold-contacts", label: "Contactos Fríos" },
  suppliers: { path: "/suppliers", label: "Proveedores" },
  checklists: { path: "/checklists", label: "Checklists" },
  focus: { path: "/focus", label: "Focus" },
  todo: { path: "/todo", label: "To-Do" },
  templates: { path: "/templates", label: "Plantillas" },
  sequences: { path: "/sequences", label: "Secuencias" },
  flows: { path: "/flows", label: "Flows" },
  automations: { path: "/automations", label: "Automatizaciones" },
  forms: { path: "/forms", label: "Formularios" },
  "lead-finder": { path: "/lead-finder", label: "Lead Finder B2B" },
  "email-finder": { path: "/email-finder", label: "Email Finder" },
  enrichment: { path: "/enrichment", label: "Enriquecimiento" },
  social: { path: "/social", label: "Social Engagement" },
  "social-outreach": { path: "/social-outreach", label: "Social Outreach" },
  radar: { path: "/radar", label: "Radar" },
  linkedin: { path: "/linkedin", label: "LinkedIn" },
  files: { path: "/files", label: "Archivos & IA" },
  backup: { path: "/backup", label: "Backup" },
  team: { path: "/team", label: "Equipo" },
  workspaces: { path: "/workspaces", label: "Workspaces" },
  analytics: { path: "/analytics", label: "Analytics" },
};

function resolveRoute(raw: string, isPreview: boolean): { path: string; label: string } | null {
  const clean = raw.toLowerCase().replace(/^\/preview/, "").replace(/^\/+/, "").trim();
  const match =
    ALLOWED_ROUTES[clean] ||
    Object.values(ALLOWED_ROUTES).find((r) => r.path.replace(/^\//, "") === clean) ||
    null;
  if (!match) return null;
  return {
    path: isPreview ? `/preview${match.path}` : match.path,
    label: match.label,
  };
}

function logAiAction(action: string, detail: string, target: string) {
  appendAuditLog({
    type: "support",
    user: "Asistente IA",
    action,
    detail,
    target,
    status: "success",
  });
}

function notifyLegacyStorage(key: string) {
  const ws = localStorage.getItem("localrank_active_workspace") || "default";
  window.dispatchEvent(new StorageEvent("storage", { key: `localrank_ws_${ws}_${key}` }));
}

export function executeAgentAction(
  action: Record<string, unknown>,
  isPreview: boolean
): AgentActionResult {
  const type = String(action.type || "").trim();

  switch (type) {
    case "create_contact": {
      const name = String(action.name || "").trim();
      if (!name) return { message: "No se creó el contacto porque falta el nombre." };
      const contacts = loadFromStorage<Record<string, unknown>[]>("contacts", []);
      const newContact = {
        id: generateId(),
        name,
        phone: String(action.phone || ""),
        email: String(action.email || ""),
        company: String(action.company || ""),
        role: String(action.role || ""),
        image: "",
        archived: false,
        tags: Array.isArray(action.tags) ? action.tags.map(String) : [],
        createdAt: new Date().toISOString().split("T")[0],
        customFields: [],
        notes: [],
        reminders: [],
      };
      saveToStorage("contacts", [newContact, ...contacts]);
      notifyLegacyStorage("contacts");
      logAiAction("Contacto creado por IA", name, "Contactos");
      return {
        message: `Contacto "${name}" guardado.`,
        navigateTo: isPreview ? "/preview/contacts" : "/contacts",
        navigateLabel: "Ver Contactos",
      };
    }

    case "archive_contact": {
      const name = String(action.name || "").toLowerCase().trim();
      if (!name) return { message: "Indica el nombre del contacto a archivar." };
      const contacts = loadFromStorage<Record<string, unknown>[]>("contacts", []);
      const updated = contacts.map((c) =>
        String(c.name || "").toLowerCase().includes(name) ? { ...c, archived: true } : c
      );
      const found = updated.some((c, i) => c.archived !== contacts[i]?.archived);
      if (!found) return { message: `No encontré un contacto llamado "${action.name}".` };
      saveToStorage("contacts", updated);
      notifyLegacyStorage("contacts");
      logAiAction("Contacto archivado por IA", String(action.name), "Contactos");
      return { message: `Contacto "${action.name}" archivado.` };
    }

    case "create_task": {
      const title = String(action.title || "").trim();
      if (!title) return { message: "Falta el título de la tarea." };
      const tasks = loadFromStorage<Record<string, unknown>[]>("tasks", []);
      const newTask = {
        id: generateId(),
        title,
        done: false,
        priority: String(action.priority || "media"),
        dueDate: String(action.dueDate || ""),
        assignee: String(action.assignee || ""),
        tags: Array.isArray(action.tags) ? action.tags.map(String) : [],
        createdAt: new Date().toISOString().split("T")[0],
      };
      saveToStorage("tasks", [newTask, ...tasks]);
      notifyLegacyStorage("tasks");
      logAiAction("Tarea creada por IA", title, "Tareas");
      return {
        message: `Tarea "${title}" guardada.`,
        navigateTo: isPreview ? "/preview/tasks" : "/tasks",
        navigateLabel: "Ver Tareas",
      };
    }

    case "complete_task": {
      const query = String(action.title || "").toLowerCase().trim();
      if (!query) return { message: "Indica qué tarea marcar como completada." };
      const tasks = loadFromStorage<Record<string, unknown>[]>("tasks", []);
      let matched = "";
      const updated = tasks.map((t) => {
        if (!matched && String(t.title || "").toLowerCase().includes(query)) {
          matched = String(t.title);
          return { ...t, done: true, status: "completed" };
        }
        return t;
      });
      if (!matched) return { message: `No encontré ninguna tarea que coincida con "${action.title}".` };
      saveToStorage("tasks", updated);
      notifyLegacyStorage("tasks");
      logAiAction("Tarea completada por IA", matched, "Tareas");
      return { message: `Tarea "${matched}" marcada como completada.` };
    }

    case "create_note": {
      const title = String(action.title || "Nota sin título").trim();
      const notes = loadFromStorage<Record<string, unknown>[]>("notes", []);
      const newNote = {
        id: generateId(),
        title,
        content: String(action.content || ""),
        pinned: Boolean(action.pinned),
        tags: Array.isArray(action.tags) ? action.tags.map(String) : [],
        image: "",
        createdAt: new Date().toISOString().split("T")[0],
      };
      saveToStorage("notes", [newNote, ...notes]);
      notifyLegacyStorage("notes");
      logAiAction("Nota creada por IA", title, "Notas");
      return {
        message: `Nota "${title}" guardada.`,
        navigateTo: isPreview ? "/preview/notes" : "/notes",
        navigateLabel: "Ver Notas",
      };
    }

    case "create_lead": {
      const name = String(action.name || "").trim();
      if (!name) return { message: "Falta el nombre del lead." };
      const leads = loadFromStorage<Record<string, unknown>[]>("pipeline_leads", []);
      const stages = loadFromStorage<Record<string, unknown>[]>("pipeline_stages", []);
      const stageId = String(action.stageId || stages[0]?.id || "s1");
      const newLead = {
        id: generateId(),
        name,
        company: String(action.company || ""),
        value: String(action.value || "$0"),
        stageId,
      };
      saveToStorage("pipeline_leads", [newLead, ...leads]);
      logAiAction("Lead agregado por IA", `${name} (${newLead.value})`, "Pipeline");
      return {
        message: `Lead "${name}" agregado al pipeline.`,
        navigateTo: isPreview ? "/preview/pipeline" : "/pipeline",
        navigateLabel: "Ver Pipeline",
      };
    }

    case "create_company": {
      const name = String(action.name || "").trim();
      if (!name) return { message: "Falta el nombre de la compañía." };
      const companies = loadFromStorage<Record<string, unknown>[]>("companies", []);
      const newCompany = {
        id: generateId(),
        name,
        industry: String(action.industry || ""),
        phone: String(action.phone || ""),
        website: String(action.website || ""),
        city: String(action.city || ""),
        country: String(action.country || ""),
        employees: String(action.employees || ""),
        notes: [],
        customFields: [],
        createdAt: new Date().toISOString().split("T")[0],
      };
      saveToStorage("companies", [newCompany, ...companies]);
      logAiAction("Compañía creada por IA", name, "Compañías");
      return {
        message: `Compañía "${name}" guardada.`,
        navigateTo: isPreview ? "/preview/companies" : "/companies",
        navigateLabel: "Ver Compañías",
      };
    }

    case "create_reminder": {
      const title = String(action.title || "").trim();
      if (!title) return { message: "Falta el título del recordatorio." };
      const reminders = loadFromStorage<Record<string, unknown>[]>("reminders_v2", []);
      const newRem = {
        id: generateId(),
        title,
        description: String(action.description || ""),
        dateTime: String(action.dateTime || new Date(Date.now() + 3600_000).toISOString().slice(0, 16)),
        active: true,
        dismissed: false,
      };
      saveToStorage("reminders_v2", [newRem, ...reminders]);
      logAiAction("Recordatorio creado por IA", title, "Recordatorios");
      return {
        message: `Recordatorio "${title}" guardado.`,
        navigateTo: isPreview ? "/preview/reminders" : "/reminders",
        navigateLabel: "Ver Recordatorios",
      };
    }

    case "create_appointment": {
      const title = String(action.title || "").trim();
      if (!title) return { message: "Falta el título de la reunión." };
      const calendars = loadFromStorage<Array<{ id: string }>>("calendars", []);
      const defaultCalId = calendars[0]?.id || "cal1";
      const appts = loadFromStorage<Record<string, unknown>[]>("calendar_appointments", []);
      const today = new Date().toISOString().split("T")[0]!;
      const newAppt = {
        id: generateId(),
        title,
        date: String(action.date || today),
        time: String(action.time || "09:00"),
        duration: String(action.duration || "45min"),
        calendarId: defaultCalId,
        contact: String(action.contact || ""),
        type: "appointment",
        notes: String(action.notes || "Agendada desde el Asistente IA"),
        done: false,
      };
      saveToStorage("calendar_appointments", [newAppt, ...appts]);
      notifyLegacyStorage("calendar_appointments");
      logAiAction("Reunión agendada por IA", `${title} (${newAppt.date} ${newAppt.time})`, "Calendario");
      return {
        message: `Reunión "${title}" agendada para el ${newAppt.date} a las ${newAppt.time}.`,
        navigateTo: isPreview ? "/preview/calendar" : "/calendar",
        navigateLabel: "Ver Calendario",
      };
    }

    case "create_tag": {
      const name = String(action.name || "").trim();
      if (!name) return { message: "Falta el nombre de la etiqueta." };
      const color = String(action.color || "#3b82f6");
      const existing = loadTags().find((t) => t.name.toLowerCase() === name.toLowerCase());
      if (existing) return { message: `La etiqueta "${existing.name}" ya existe.` };
      createTag(
        name,
        /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#3b82f6",
        String(action.description || "Creada desde el Asistente IA"),
        ["contactos", "conversaciones", "notas", "tareas"]
      );
      logAiAction("Etiqueta creada por IA", name, "Etiquetas");
      return {
        message: `Etiqueta "${name}" creada.`,
        navigateTo: isPreview ? "/preview/labels" : "/labels",
        navigateLabel: "Ver Etiquetas",
      };
    }

    case "create_macro": {
      const title = String(action.title || "").trim();
      const body = String(action.body || "").trim();
      const rawShortcut = String(action.shortcut || "").trim();
      if (!title || !body) return { message: "Para crear una macro necesito título y mensaje." };
      const shortcut = rawShortcut
        ? rawShortcut.startsWith("/") ? rawShortcut : `/${rawShortcut}`
        : `/${title.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 12) || "macro"}`;
      const macros = loadMacros();
      const newMacro: MacroReply = {
        id: generateId(),
        shortcut,
        title,
        body,
        media: [],
        channel: (action.channel === "whatsapp" || action.channel === "email" ? action.channel : "both"),
        schedule: { enabled: false, delay: "Inmediato" },
        sequence: { enabled: false, steps: [] },
        roundRobin: { enabled: false, agents: [] },
        category: String(action.category || "General"),
        usageCount: 0,
        actions: {
          setStatus: (["open", "pending", "snoozed", "resolved"].includes(String(action.setStatus))
            ? String(action.setStatus) as ConversationStatus
            : ""),
          setPriority: (["low", "normal", "high", "urgent"].includes(String(action.setPriority))
            ? String(action.setPriority) as ConversationPriority
            : ""),
          addTags: Array.isArray(action.tags) ? action.tags.map(String) : [],
          assignTo: action.assignTo ? String(action.assignTo) : "",
          assignTeam: action.assignTeam ? String(action.assignTeam) : "",
        },
      };
      saveToStorage("quick_replies", [newMacro, ...macros]);
      logAiAction("Macro creada por IA", `${shortcut}: ${title}`, "Macros");
      return {
        message: `Macro "${shortcut}" (${title}) guardada y lista para usar en la Bandeja.`,
        navigateTo: isPreview ? "/preview/settings/quick-replies" : "/settings/quick-replies",
        navigateLabel: "Ver Macros",
      };
    }

    case "create_help_article": {
      const title = String(action.title || "").trim();
      const content = String(action.content || "").trim();
      if (!title || !content) return { message: "Para crear un artículo necesito título y contenido." };
      const slug = title
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const article: HelpArticle = {
        id: generateId(),
        title,
        slug: slug || generateId(),
        category: String(action.category || "General"),
        content,
        language: action.language === "en" ? "en" : "es",
        published: action.published !== false,
        views: 0,
        helpfulYes: 0,
        helpfulNo: 0,
        updatedAt: new Date().toISOString(),
      };
      saveHelpArticles([article, ...loadHelpArticles()]);
      logAiAction("Artículo de ayuda creado por IA", title, "Centro de Ayuda");
      return {
        message: `Artículo "${title}" guardado en el Centro de Ayuda.`,
        navigateTo: isPreview ? "/preview/help-center" : "/help-center",
        navigateLabel: "Ver Centro de Ayuda",
      };
    }

    case "update_conversation": {
      const name = String(action.contactName || action.name || "").toLowerCase().trim();
      if (!name) return { message: "Indica el nombre del contacto de la conversación." };
      const convos = loadFromStorage<SupportConversation[]>("inbox_conversations", []).map(normalizeConversation);
      let matchedName = "";
      const nowIso = new Date().toISOString();
      const updated = convos.map((c) => {
        if (!matchedName && c.contactName.toLowerCase().includes(name)) {
          matchedName = c.contactName;
          const nextStatus = ["open", "pending", "snoozed", "resolved"].includes(String(action.status))
            ? (String(action.status) as ConversationStatus)
            : c.status;
          const nextPriority = ["low", "normal", "high", "urgent"].includes(String(action.priority))
            ? (String(action.priority) as ConversationPriority)
            : c.priority;
          const addTags = Array.isArray(action.tags) ? action.tags.map(String) : [];
          return {
            ...c,
            status: nextStatus,
            priority: nextPriority,
            assignee: action.assignee ? String(action.assignee) : c.assignee,
            team: action.team ? String(action.team) : c.team,
            tags: addTags.length > 0 ? Array.from(new Set([...(c.tags || []), ...addTags])) : c.tags,
            resolvedAt: nextStatus === "resolved" ? nowIso : nextStatus === "open" ? null : c.resolvedAt,
            snoozedUntil:
              nextStatus === "snoozed" && Number(action.snoozeMinutes) > 0
                ? new Date(Date.now() + Number(action.snoozeMinutes) * 60000).toISOString()
                : nextStatus !== "snoozed"
                ? null
                : c.snoozedUntil,
          };
        }
        return c;
      });
      if (!matchedName) return { message: `No encontré ninguna conversación de "${action.contactName || action.name}".` };
      saveToStorage("inbox_conversations", updated);
      const stLabel = action.status && STATUS_META[String(action.status) as ConversationStatus]
        ? ` -> ${STATUS_META[String(action.status) as ConversationStatus].label}`
        : "";
      logAiAction("Conversación actualizada por IA", `${matchedName}${stLabel}`, "Bandeja");
      return {
        message: `Conversación de "${matchedName}" actualizada${stLabel}.`,
        navigateTo: isPreview ? "/preview/inbox" : "/inbox",
        navigateLabel: "Ir a Bandeja",
      };
    }

    case "add_internal_note": {
      const name = String(action.contactName || action.name || "").toLowerCase().trim();
      const noteText = String(action.text || action.note || "").trim();
      if (!name || !noteText) return { message: "Necesito el nombre del contacto y el texto de la nota interna." };
      const convos = loadFromStorage<SupportConversation[]>("inbox_conversations", []).map(normalizeConversation);
      let matchedName = "";
      const now = new Date();
      const updated = convos.map((c) => {
        if (!matchedName && c.contactName.toLowerCase().includes(name)) {
          matchedName = c.contactName;
          return {
            ...c,
            messages: [
              ...c.messages,
              {
                id: generateId(),
                direction: "out" as const,
                text: noteText,
                timestamp: now.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }),
                createdAt: now.toISOString(),
                isInternal: true,
                author: "Asistente IA",
              },
            ],
          };
        }
        return c;
      });
      if (!matchedName) return { message: `No encontré ninguna conversación de "${action.contactName || action.name}".` };
      saveToStorage("inbox_conversations", updated);
      logAiAction("Nota interna añadida por IA", `${matchedName}: ${noteText.slice(0, 70)}`, "Bandeja");
      return {
        message: `Nota interna privada guardada en la conversación de "${matchedName}".`,
        navigateTo: isPreview ? "/preview/inbox" : "/inbox",
        navigateLabel: "Ver en Bandeja",
      };
    }

    case "create_routing_rule": {
      const name = String(action.name || "").trim();
      if (!name) return { message: "Falta el nombre de la regla de asignación." };
      const rules = loadRoutingRules();
      const rule: RoutingRule = {
        id: generateId(),
        name,
        field: String(action.field || "canal"),
        condition: String(action.condition || "es igual a"),
        value: String(action.value || ""),
        assignTo: String(action.assignTo || "Equipo completo"),
        team: String(action.team || "Soporte"),
        method:
          action.method === "specific" || action.method === "least_loaded" || action.method === "round_robin"
            ? action.method
            : "round_robin",
        active: true,
        assigned: 0,
      };
      saveToStorage("lead_routing", [rule, ...rules]);
      logAiAction("Regla de asignación creada por IA", name, "Lead Routing");
      return {
        message: `Regla de asignación "${name}" creada.`,
        navigateTo: isPreview ? "/preview/lead-routing" : "/lead-routing",
        navigateLabel: "Ver Lead Routing",
      };
    }

    case "update_sla_policy": {
      const priority = String(action.priority || "").toLowerCase();
      if (!["low", "normal", "high", "urgent"].includes(priority)) {
        return { message: "Especifica una prioridad válida: low, normal, high o urgent." };
      }
      const policies = loadSlaPolicies();
      const next = policies.map((p) =>
        p.priority === priority
          ? {
              ...p,
              firstResponseMinutes:
                Number(action.firstResponseMinutes) > 0 ? Number(action.firstResponseMinutes) : p.firstResponseMinutes,
              resolutionMinutes:
                Number(action.resolutionMinutes) > 0 ? Number(action.resolutionMinutes) : p.resolutionMinutes,
              enabled: typeof action.enabled === "boolean" ? action.enabled : p.enabled,
            }
          : p
      );
      saveSlaPolicies(next);
      logAiAction("Política SLA actualizada por IA", `Prioridad ${priority}`, "SLA");
      return {
        message: `Política SLA de prioridad "${priority}" actualizada.`,
        navigateTo: isPreview ? "/preview/support-settings" : "/support-settings",
        navigateLabel: "Ver SLA & CSAT",
      };
    }

    case "navigate": {
      const target = resolveRoute(String(action.route || action.module || ""), isPreview);
      if (!target) return { message: `No encontré la pantalla "${action.route || action.module}".` };
      return {
        message: `Abriendo **${target.label}**.`,
        navigateTo: target.path,
        navigateLabel: `Ir a ${target.label}`,
      };
    }

    default:
      return { message: "" };
  }
}
