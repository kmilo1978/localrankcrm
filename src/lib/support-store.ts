/**
 * Núcleo compartido de Atención al Cliente (estilo Libredesk) para LocalRank CRM.
 * Reutiliza las claves existentes de localStorage (inbox_conversations, inbox_channels,
 * quick_replies, lead_routing, crm_tags) para NO duplicar datos ni romper nada existente.
 */

import { generateId, loadFromStorage, saveToStorage } from "@/lib/local-storage";
import { createTag, loadTags } from "@/lib/tags";

export type ConversationStatus = "open" | "pending" | "snoozed" | "resolved";
export type ConversationPriority = "low" | "normal" | "high" | "urgent";

export type Attachment = { id: string; name: string; size: string; type: string };

export type SupportMessage = {
  id: string;
  direction: "in" | "out";
  text: string;
  timestamp: string;
  createdAt?: string;
  aiGenerated?: boolean;
  channel?: string;
  attachments?: Attachment[];
  /** Nota interna privada: visible solo para el equipo, nunca para el cliente. */
  isInternal?: boolean;
  author?: string;
};

export type ConvoReminder = { id: string; text: string; date: string; done: boolean };

export type CsatResponse = {
  rating: number; // 1 a 5
  comment?: string;
  submittedAt: string;
};

export type SupportChannel =
  | "whatsapp"
  | "whatsapp2"
  | "whatsapp3"
  | "webchat"
  | "lety"
  | "email"
  | "instagram"
  | "facebook"
  | "linkedin"
  | "x"
  | "quora"
  | "reddit"
  | "telegram"
  | "tiktok"
  | "gmail"
  | "sms";

export type SupportConversation = {
  id: string;
  contactName: string;
  phone: string;
  channel: SupportChannel;
  lastMessage: string;
  unread: number;
  messages: SupportMessage[];
  aiEnabled: boolean;
  reminders: ConvoReminder[];
  /** Campos de mesa de soporte (compatibles con registros previos). */
  status?: ConversationStatus;
  priority?: ConversationPriority;
  assignee?: string;
  team?: string;
  tags?: string[];
  snoozedUntil?: string | null;
  createdAt?: string;
  firstResponseAt?: string | null;
  resolvedAt?: string | null;
  csat?: CsatResponse | null;
  customAttributes?: Record<string, string>;
};

export type MacroActions = {
  setStatus?: ConversationStatus | "";
  setPriority?: ConversationPriority | "";
  addTags?: string[];
  assignTo?: string;
  assignTeam?: string;
  snoozeMinutes?: number;
};

export type QuickMedia = { id: string; type: "image" | "video" | "audio"; name: string };

export type MacroReply = {
  id: string;
  shortcut: string;
  title: string;
  body: string;
  media: QuickMedia[];
  channel: "whatsapp" | "email" | "both";
  schedule: { enabled: boolean; delay: string };
  sequence: { enabled: boolean; steps: string[] };
  roundRobin: { enabled: boolean; agents: string[] };
  category: string;
  usageCount: number;
  /** Acciones adicionales en 1 clic (evolución de Respuestas rápidas a Macros). */
  actions?: MacroActions;
};

export type SlaPolicy = {
  id: string;
  name: string;
  priority: ConversationPriority;
  firstResponseMinutes: number;
  resolutionMinutes: number;
  businessHoursOnly: boolean;
  enabled: boolean;
};

export type CsatConfig = {
  enabled: boolean;
  autoSendOnResolve: boolean;
  question: string;
  followUpPrompt: string;
};

export type WidgetConfig = {
  enabled: boolean;
  title: string;
  subtitle: string;
  primaryColor: string;
  welcomeMessage: string;
  position: "bottom-right" | "bottom-left";
  allowedDomains: string;
};

export type HelpArticle = {
  id: string;
  title: string;
  slug: string;
  category: string;
  content: string;
  language: "es" | "en";
  published: boolean;
  views: number;
  helpfulYes: number;
  helpfulNo: number;
  updatedAt: string;
};

export type AuditEntry = {
  id: string;
  type: "change" | "workflow" | "login" | "error" | "support";
  user: string;
  action: string;
  detail: string;
  target: string;
  time: string;
  createdAt?: string;
  status: "success" | "error" | "info";
};

export type RoutingRule = {
  id: string;
  name: string;
  condition: string;
  field: string;
  value: string;
  assignTo: string;
  team?: string;
  maxActivePerAgent?: number;
  method: "specific" | "round_robin" | "least_loaded";
  active: boolean;
  assigned: number;
};

export const SUPPORT_AGENTS = ["Camilo Rivera", "Ana López", "Juan Pérez", "María Gómez"];
export const SUPPORT_TEAMS = ["Ventas", "Soporte", "Onboarding", "Cobranza"];

export const STATUS_META: Record<ConversationStatus, { label: string; className: string }> = {
  open: { label: "Abierta", className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300" },
  pending: { label: "Pendiente", className: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300" },
  snoozed: { label: "Pospuesta", className: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300" },
  resolved: { label: "Resuelta", className: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
};

export const PRIORITY_META: Record<ConversationPriority, { label: string; className: string }> = {
  low: { label: "Baja", className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
  normal: { label: "Normal", className: "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300" },
  high: { label: "Alta", className: "bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300" },
  urgent: { label: "Urgente", className: "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300" },
};

export const DEFAULT_SLA_POLICIES: SlaPolicy[] = [
  { id: "sla_urgent", name: "Urgente", priority: "urgent", firstResponseMinutes: 15, resolutionMinutes: 120, businessHoursOnly: false, enabled: true },
  { id: "sla_high", name: "Alta", priority: "high", firstResponseMinutes: 30, resolutionMinutes: 240, businessHoursOnly: true, enabled: true },
  { id: "sla_normal", name: "Normal", priority: "normal", firstResponseMinutes: 120, resolutionMinutes: 1440, businessHoursOnly: true, enabled: true },
  { id: "sla_low", name: "Baja", priority: "low", firstResponseMinutes: 240, resolutionMinutes: 2880, businessHoursOnly: true, enabled: true },
];

export const DEFAULT_CSAT_CONFIG: CsatConfig = {
  enabled: true,
  autoSendOnResolve: true,
  question: "¿Qué tan satisfecho quedaste con nuestra atención?",
  followUpPrompt: "Cuéntanos brevemente cómo podemos mejorar (opcional).",
};

export const DEFAULT_WIDGET_CONFIG: WidgetConfig = {
  enabled: true,
  title: "Soporte LocalRank",
  subtitle: "Respondemos en pocos minutos",
  primaryColor: "#1d4ed8",
  welcomeMessage: "Hola, ¿en qué te podemos ayudar hoy?",
  position: "bottom-right",
  allowedDomains: "localrank.com.co, localhost",
};

export const DEFAULT_HELP_ARTICLES: HelpArticle[] = [
  {
    id: "ha_1",
    title: "Cómo conectar WhatsApp Business en el CRM",
    slug: "conectar-whatsapp-business",
    category: "Canales",
    content: "Para conectar tu línea de WhatsApp Business entra a Ajustes > WhatsApp y sigue los 3 pasos: ingresa tu WABA ID, Phone Number ID y Token permanente de Meta Cloud API. Luego valida el webhook para recibir mensajes en la Bandeja Unificada.",
    language: "es",
    published: true,
    views: 0,
    helpfulYes: 0,
    helpfulNo: 0,
    updatedAt: "2026-12-18T00:00:00.000Z",
  },
  {
    id: "ha_2",
    title: "Cómo crear y usar Macros de 1 clic",
    slug: "usar-macros-un-clic",
    category: "Productividad",
    content: "Abre Conversaciones > Macros & Resp. y edita cualquier atajo (como /hola o /demo). Puedes añadir acciones automáticas: cambiar el estado, asignar a un agente, agregar etiquetas o posponer la conversación. Dentro del chat escribe / o pulsa el botón Macros.",
    language: "es",
    published: true,
    views: 0,
    helpfulYes: 0,
    helpfulNo: 0,
    updatedAt: "2026-12-18T00:00:00.000Z",
  },
  {
    id: "ha_3",
    title: "Cómo funcionan los tiempos límite (SLA) y encuestas CSAT",
    slug: "tiempos-sla-y-encuestas-csat",
    category: "Soporte",
    content: "En Conversaciones > SLA & CSAT puedes definir metas de primera respuesta y resolución según prioridad (Urgente, Alta, Normal o Baja). Cuando una conversación se marca como Resuelta, si CSAT está activo, se habilita la calificación de 1 a 5 estrellas para medir satisfacción.",
    language: "es",
    published: true,
    views: 0,
    helpfulYes: 0,
    helpfulNo: 0,
    updatedAt: "2026-12-18T00:00:00.000Z",
  },
  {
    id: "ha_4",
    title: "How to embed the live chat widget on your site",
    slug: "embed-live-chat-widget",
    category: "Channels",
    content: "Open Conversations > SLA & CSAT > Widget Chat en Vivo. Configure your title, greeting and brand color, then copy the script tag before the closing body tag on your website. Visitor messages land directly in the Unified Inbox.",
    language: "en",
    published: true,
    views: 0,
    helpfulYes: 0,
    helpfulNo: 0,
    updatedAt: "2026-12-18T00:00:00.000Z",
  },
];

/* ------------------ Storage helpers ------------------ */

export const DEFAULT_MACROS: MacroReply[] = [
  {
    id: "qr1",
    shortcut: "/hola",
    title: "Saludo inicial",
    body: "¡Hola {{nombre}}! Gracias por escribirnos. Soy {{agente}} de {{empresa}}. ¿En qué te podemos ayudar hoy?",
    media: [],
    channel: "both",
    schedule: { enabled: false, delay: "Inmediato" },
    sequence: { enabled: false, steps: [] },
    roundRobin: { enabled: true, agents: ["Camilo Rivera", "Ana López", "Juan Pérez"] },
    category: "General",
    usageCount: 0,
    actions: { setStatus: "open", addTags: ["Nuevo lead"] },
  },
  {
    id: "qr2",
    shortcut: "/precio",
    title: "Info de precios",
    body: "Hola {{nombre}}, nuestros planes se ajustan a tu equipo. Te comparto las opciones principales:\n\n- Starter: $99/mes\n- Pro: $249/mes\n- Enterprise: Personalizado\n\n¿Cuál se adapta mejor a tu negocio?",
    media: [],
    channel: "whatsapp",
    schedule: { enabled: false, delay: "Inmediato" },
    sequence: { enabled: false, steps: [] },
    roundRobin: { enabled: false, agents: [] },
    category: "Ventas",
    usageCount: 0,
    actions: { setStatus: "pending", addTags: ["Seguimiento"], assignTeam: "Ventas" },
  },
  {
    id: "qr3",
    shortcut: "/demo",
    title: "Agendar demo",
    body: "Perfecto {{nombre}}, te muestro cómo funciona en una sesión de 20 minutos. Escríbenos el día y la hora que prefieras y la confirmamos.",
    media: [],
    channel: "both",
    schedule: { enabled: false, delay: "Inmediato" },
    sequence: { enabled: false, steps: [] },
    roundRobin: { enabled: true, agents: ["Ana López", "María Gómez"] },
    category: "Ventas",
    usageCount: 0,
    actions: { setStatus: "pending", setPriority: "high", addTags: ["Reunión"], assignTeam: "Ventas" },
  },
  {
    id: "qr4",
    shortcut: "/resolver",
    title: "Cierre de ticket soporte",
    body: "¡Nos alegra haberte ayudado, {{nombre}}! Marcamos esta conversación como resuelta. Si necesitas algo más, escríbenos cuando quieras.",
    media: [],
    channel: "both",
    schedule: { enabled: false, delay: "Inmediato" },
    sequence: { enabled: false, steps: [] },
    roundRobin: { enabled: false, agents: [] },
    category: "Soporte",
    usageCount: 0,
    actions: { setStatus: "resolved", addTags: ["Soporte"] },
  },
  {
    id: "qr5",
    shortcut: "/espera",
    title: "Posponer esperando datos",
    body: "Gracias {{nombre}}. Quedamos atentos a la información que nos indicaste para avanzar. Te volveremos a escribir mañana si no recibimos respuesta.",
    media: [],
    channel: "both",
    schedule: { enabled: false, delay: "Inmediato" },
    sequence: { enabled: false, steps: [] },
    roundRobin: { enabled: false, agents: [] },
    category: "Seguimiento",
    usageCount: 0,
    actions: { setStatus: "snoozed", snoozeMinutes: 1440, addTags: ["Seguimiento"] },
  },
];

export const DEFAULT_ROUTING_RULES: RoutingRule[] = [
  { id: "rr1", name: "Widget Web -> Round Robin Soporte", condition: "es igual a", field: "canal", value: "webchat", assignTo: "Equipo completo", team: "Soporte", maxActivePerAgent: 5, method: "round_robin", active: true, assigned: 0 },
  { id: "rr2", name: "WhatsApp -> Menos cargado", condition: "es igual a", field: "canal", value: "whatsapp", assignTo: "Equipo completo", team: "Ventas", maxActivePerAgent: 8, method: "least_loaded", active: true, assigned: 0 },
  { id: "rr3", name: "Prioridad urgente -> Ana López", condition: "es igual a", field: "prioridad", value: "urgent", assignTo: "Ana López", team: "Soporte", method: "specific", active: true, assigned: 0 },
  { id: "rr4", name: "Etiqueta Cliente VIP -> Camilo Rivera", condition: "contiene", field: "etiqueta", value: "Cliente VIP", assignTo: "Camilo Rivera", team: "Ventas", method: "specific", active: true, assigned: 0 },
];

export function loadMacros(): MacroReply[] {
  return loadFromStorage<MacroReply[]>("quick_replies", DEFAULT_MACROS);
}

export function loadRoutingRules(): RoutingRule[] {
  return loadFromStorage<RoutingRule[]>("lead_routing", DEFAULT_ROUTING_RULES);
}

export function loadSlaPolicies(): SlaPolicy[] {
  return loadFromStorage<SlaPolicy[]>("support_sla_policies", DEFAULT_SLA_POLICIES);
}

export function saveSlaPolicies(policies: SlaPolicy[]): void {
  saveToStorage("support_sla_policies", policies);
}

export function loadCsatConfig(): CsatConfig {
  return loadFromStorage<CsatConfig>("support_csat_config", DEFAULT_CSAT_CONFIG);
}

export function saveCsatConfig(config: CsatConfig): void {
  saveToStorage("support_csat_config", config);
}

export function loadWidgetConfig(): WidgetConfig {
  return loadFromStorage<WidgetConfig>("support_widget_config", DEFAULT_WIDGET_CONFIG);
}

export function saveWidgetConfig(config: WidgetConfig): void {
  saveToStorage("support_widget_config", config);
}

export function loadHelpArticles(): HelpArticle[] {
  return loadFromStorage<HelpArticle[]>("support_help_articles", DEFAULT_HELP_ARTICLES);
}

export function saveHelpArticles(articles: HelpArticle[]): void {
  saveToStorage("support_help_articles", articles);
}

export function loadAuditLogs(): AuditEntry[] {
  return loadFromStorage<AuditEntry[]>("support_audit_logs", []);
}

export function appendAuditLog(entry: Omit<AuditEntry, "id" | "time" | "createdAt">): void {
  const existing = loadAuditLogs();
  const now = new Date();
  const newEntry: AuditEntry = {
    ...entry,
    id: generateId(),
    time: now.toLocaleString("es", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }),
    createdAt: now.toISOString(),
  };
  saveToStorage("support_audit_logs", [newEntry, ...existing].slice(0, 200));
}

/* ------------------ Normalization ------------------ */

export function normalizeConversation(c: SupportConversation): SupportConversation {
  const nowIso = new Date().toISOString();
  let status: ConversationStatus = c.status || "open";
  let snoozedUntil = c.snoozedUntil ?? null;
  // Si venció el posponer, reabrir automáticamente
  if (status === "snoozed" && snoozedUntil && new Date(snoozedUntil).getTime() <= Date.now()) {
    status = "open";
    snoozedUntil = null;
  }
  return {
    ...c,
    status,
    priority: c.priority || "normal",
    assignee: c.assignee || "",
    team: c.team || "",
    tags: Array.isArray(c.tags) ? c.tags : [],
    snoozedUntil,
    createdAt: c.createdAt || nowIso,
    firstResponseAt: c.firstResponseAt ?? null,
    resolvedAt: c.resolvedAt ?? null,
    csat: c.csat ?? null,
    customAttributes: c.customAttributes || {},
  };
}

export function interpolateTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? `{{${key}}}`);
}

/* ------------------ SLA calculation ------------------ */

export type SlaResult = {
  state: "ok" | "at_risk" | "breached" | "met" | "paused" | "none";
  label: string;
  targetType: "first_response" | "resolution";
  remainingMinutes: number;
  progressPct: number;
};

export function computeSlaStatus(
  raw: SupportConversation,
  policies: SlaPolicy[],
  nowMs: number = Date.now()
): SlaResult {
  const convo = normalizeConversation(raw);
  const policy = policies.find((p) => p.priority === convo.priority && p.enabled);
  if (!policy) {
    return { state: "none", label: "Sin SLA", targetType: "first_response", remainingMinutes: 0, progressPct: 0 };
  }
  if (convo.status === "resolved") {
    const startMs = new Date(convo.createdAt || nowMs).getTime();
    const endMs = convo.resolvedAt ? new Date(convo.resolvedAt).getTime() : nowMs;
    const elapsedMin = Math.max(0, (endMs - startMs) / 60000);
    const met = elapsedMin <= policy.resolutionMinutes;
    return {
      state: met ? "met" : "breached",
      label: met ? "SLA cumplido" : "Resuelta fuera de SLA",
      targetType: "resolution",
      remainingMinutes: Math.round(policy.resolutionMinutes - elapsedMin),
      progressPct: Math.min(100, Math.round((elapsedMin / policy.resolutionMinutes) * 100)),
    };
  }
  if (convo.status === "snoozed") {
    return { state: "paused", label: "SLA en pausa", targetType: "resolution", remainingMinutes: 0, progressPct: 0 };
  }

  const startMs = new Date(convo.createdAt || nowMs).getTime();
  const hasFirstReply = Boolean(convo.firstResponseAt) || convo.messages.some((m) => m.direction === "out" && !m.isInternal);
  const targetMinutes = hasFirstReply ? policy.resolutionMinutes : policy.firstResponseMinutes;
  const targetType = hasFirstReply ? "resolution" : "first_response";
  const elapsedMin = Math.max(0, (nowMs - startMs) / 60000);
  const remaining = Math.round(targetMinutes - elapsedMin);
  const progressPct = Math.min(100, Math.round((elapsedMin / Math.max(1, targetMinutes)) * 100));

  const fmt = (m: number) => {
    const abs = Math.abs(m);
    if (abs < 60) return `${abs} min`;
    const h = Math.floor(abs / 60);
    const rm = abs % 60;
    return rm > 0 ? `${h}h ${rm}m` : `${h}h`;
  };

  if (remaining < 0) {
    return {
      state: "breached",
      label: `${hasFirstReply ? "Resolución" : "1ra resp."} vencida hace ${fmt(remaining)}`,
      targetType,
      remainingMinutes: remaining,
      progressPct: 100,
    };
  }
  if (progressPct >= 75) {
    return {
      state: "at_risk",
      label: `En riesgo: ${fmt(remaining)}`,
      targetType,
      remainingMinutes: remaining,
      progressPct,
    };
  }
  return {
    state: "ok",
    label: `${hasFirstReply ? "Resolución" : "1ra resp."} en ${fmt(remaining)}`,
    targetType,
    remainingMinutes: remaining,
    progressPct,
  };
}

/* ------------------ Lead Routing & Round-Robin real ------------------ */

function matchCondition(actual: string, condition: string, expected: string): boolean {
  const a = actual.toLowerCase().trim();
  const b = expected.toLowerCase().trim();
  if (!b) return true;
  if (condition === "contiene") return a.includes(b);
  if (condition === "mayor que") return Number(a) > Number(b);
  if (condition === "menor que") return Number(a) < Number(b);
  return a === b;
}

export function applyRoutingRules(
  convo: SupportConversation,
  allConversations: SupportConversation[]
): { assignee: string; team: string; ruleName: string } | null {
  const rules = loadRoutingRules();
  const activeRules = rules.filter((r) => r.active);
  if (activeRules.length === 0) return null;

  const cursorMap = loadFromStorage<Record<string, number>>("lead_routing_cursors", {});

  for (const rule of activeRules) {
    let actualValue = "";
    switch (rule.field) {
      case "canal":
        actualValue = convo.channel;
        break;
      case "etiqueta":
        actualValue = (convo.tags || []).join(" ");
        break;
      case "prioridad":
        actualValue = convo.priority || "normal";
        break;
      case "fuente":
        actualValue = convo.channel === "webchat" ? "webchat" : convo.channel;
        break;
      default:
        actualValue = convo.customAttributes?.[rule.field] || "";
        break;
    }

    if (!matchCondition(actualValue, rule.condition, rule.value)) continue;

    const pool =
      rule.assignTo === "Equipo completo" || !rule.assignTo.trim()
        ? SUPPORT_AGENTS
        : rule.assignTo.split(",").map((s) => s.trim()).filter(Boolean);

    let chosen = pool[0] || SUPPORT_AGENTS[0]!;
    if (rule.method === "round_robin" && pool.length > 0) {
      const idx = (cursorMap[rule.id] || 0) % pool.length;
      chosen = pool[idx]!;
      cursorMap[rule.id] = idx + 1;
      saveToStorage("lead_routing_cursors", cursorMap);
    } else if (rule.method === "least_loaded" && pool.length > 0) {
      const counts = new Map<string, number>();
      pool.forEach((a) => counts.set(a, 0));
      allConversations.forEach((c) => {
        if ((c.status || "open") !== "resolved" && c.assignee && counts.has(c.assignee)) {
          counts.set(c.assignee, (counts.get(c.assignee) || 0) + 1);
        }
      });
      const eligible = rule.maxActivePerAgent
        ? pool.filter((a) => (counts.get(a) || 0) < rule.maxActivePerAgent!)
        : pool;
      const candidates = eligible.length > 0 ? eligible : pool;
      chosen = [...candidates].sort((a, b) => (counts.get(a) || 0) - (counts.get(b) || 0))[0]!;
    }

    // Actualizar contador real de asignaciones en la regla
    saveToStorage(
      "lead_routing",
      rules.map((r) => (r.id === rule.id ? { ...r, assigned: (r.assigned || 0) + 1 } : r))
    );

    return {
      assignee: chosen,
      team: rule.team || "",
      ruleName: rule.name,
    };
  }

  return null;
}

/* ------------------ CSAT real stats ------------------ */

export function getCsatStats(conversations: SupportConversation[]) {
  const rated = conversations.filter((c) => c.csat && typeof c.csat.rating === "number");
  const total = rated.length;
  const average = total > 0 ? Number((rated.reduce((s, c) => s + (c.csat?.rating || 0), 0) / total).toFixed(1)) : 0;
  const satisfied = rated.filter((c) => (c.csat?.rating || 0) >= 4).length;
  const pctSatisfied = total > 0 ? Math.round((satisfied / total) * 100) : 0;
  const distribution = [5, 4, 3, 2, 1].map((stars) => {
    const count = rated.filter((c) => c.csat?.rating === stars).length;
    return { stars, count, pct: total > 0 ? Math.round((count / total) * 100) : 0 };
  });
  return { total, average, pctSatisfied, distribution };
}

/* ------------------ Live Chat Widget -> Inbox ------------------ */

export function submitWidgetMessage(input: { name: string; email: string; text: string }): SupportConversation {
  const existing = loadFromStorage<SupportConversation[]>("inbox_conversations", []).map(normalizeConversation);
  const now = new Date();
  const timeStr = now.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
  const msg: SupportMessage = {
    id: generateId(),
    direction: "in",
    text: input.text.trim(),
    timestamp: timeStr,
    createdAt: now.toISOString(),
    channel: "webchat",
    author: input.name.trim(),
  };

  let convo: SupportConversation = {
    id: generateId(),
    contactName: input.name.trim() || "Visitante web",
    phone: input.email.trim() || "Live Chat",
    channel: "webchat",
    lastMessage: msg.text,
    unread: 1,
    messages: [msg],
    aiEnabled: true,
    reminders: [],
    status: "open",
    priority: "normal",
    assignee: "",
    team: "Soporte",
    tags: ["Live Chat"],
    createdAt: now.toISOString(),
    firstResponseAt: null,
    resolvedAt: null,
    csat: null,
    customAttributes: { origen: "Widget web" },
  };

  const routed = applyRoutingRules(convo, existing);
  if (routed) {
    convo = {
      ...convo,
      assignee: routed.assignee,
      team: routed.team || convo.team,
    };
  }

  if (!loadTags().some((t) => t.name === "Live Chat")) {
    createTag("Live Chat", "#2563eb", "Conversaciones desde el Widget Web", ["conversaciones"]);
  }
  saveToStorage("inbox_conversations", [convo, ...existing]);
  appendAuditLog({
    type: "support",
    user: input.name.trim() || "Visitante web",
    action: "Nuevo chat desde Widget Web",
    detail: routed ? `${msg.text.slice(0, 60)} (asignado a ${routed.assignee} por "${routed.ruleName}")` : msg.text.slice(0, 80),
    target: "Live Chat",
    status: "info",
  });
  return convo;
}

/* ------------------ Lety.ai Agent -> Inbox ------------------ */

export function submitLetyEvent(input: {
  name: string;
  contact: string;
  agentName: string;
  text: string;
  reason?: string;
}): SupportConversation {
  const existing = loadFromStorage<SupportConversation[]>("inbox_conversations", []).map(normalizeConversation);
  const now = new Date();
  const timeStr = now.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
  const msg: SupportMessage = {
    id: generateId(),
    direction: "in",
    text: input.text.trim(),
    timestamp: timeStr,
    createdAt: now.toISOString(),
    channel: "lety",
    author: input.name.trim() || "Cliente Lety.ai",
  };

  let convo: SupportConversation = {
    id: generateId(),
    contactName: input.name.trim() || "Cliente Lety.ai",
    phone: input.contact.trim() || "Lety.ai",
    channel: "lety",
    lastMessage: msg.text,
    unread: 1,
    messages: [
      msg,
      ...(input.reason?.trim()
        ? [
            {
              id: generateId(),
              direction: "out" as const,
              text: `Escalado desde ${input.agentName || "Lety.ai"}: ${input.reason.trim()}`,
              timestamp: timeStr,
              createdAt: now.toISOString(),
              isInternal: true,
              author: "Lety.ai",
            },
          ]
        : []),
    ],
    aiEnabled: true,
    reminders: [],
    status: "open",
    priority: input.reason?.trim() ? "high" : "normal",
    assignee: "",
    team: "Soporte",
    tags: ["Lety.ai"],
    createdAt: now.toISOString(),
    firstResponseAt: null,
    resolvedAt: null,
    csat: null,
    customAttributes: {
      origen: "Lety.ai",
      agente_lety: input.agentName.trim() || "Lety Agent",
    },
  };

  const routed = applyRoutingRules(convo, existing);
  if (routed) {
    convo = { ...convo, assignee: routed.assignee, team: routed.team || convo.team };
  }

  if (!loadTags().some((t) => t.name === "Lety.ai")) {
    createTag("Lety.ai", "#6d28d9", "Conversaciones y leads desde Lety.ai", ["conversaciones", "contactos"]);
  }
  saveToStorage("inbox_conversations", [convo, ...existing]);
  appendAuditLog({
    type: "support",
    user: input.agentName.trim() || "Lety.ai",
    action: "Evento recibido desde Lety.ai",
    detail: routed ? `${msg.text.slice(0, 60)} (asignado a ${routed.assignee})` : msg.text.slice(0, 80),
    target: "Lety.ai",
    status: "info",
  });
  return convo;
}
