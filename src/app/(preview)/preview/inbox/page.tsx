"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  RefreshCw,
  Activity,
  AlarmClock,
  ArrowLeft,
  Bell,
  Bot,
  CheckCircle2,
  Facebook,
  FileText,
  Globe,
  Instagram,
  Link2,
  Linkedin,
  Lock,
  Mail,
  MessageSquare,
  PanelRight,
  CalendarDays,
  Paperclip,
  Phone,
  Plus,
  RotateCcw,
  Send,
  Settings,
  ShieldAlert,
  Star,
  Tag,
  Trash2,
  UserCheck,
  Wifi,
  WifiOff,
  X,
  Zap,
} from "lucide-react";
import { loadFromStorage, saveToStorage, generateId } from "@/lib/local-storage";
import { loadTags, type CrmTag } from "@/lib/tags";
import { getSavedComposioKey, loadSyncMeta, syncGmailToInbox } from "@/lib/composio-client";
import { InboxCalendarPanel } from "@/components/inbox-calendar-panel";
import { callAI } from "@/lib/ai-client";
import {
  appendAuditLog,
  applyRoutingRules,
  computeSlaStatus,
  interpolateTemplate,
  loadCsatConfig,
  loadHelpArticles,
  loadMacros,
  loadSlaPolicies,
  normalizeConversation,
  PRIORITY_META,
  STATUS_META,
  SUPPORT_AGENTS,
  SUPPORT_TEAMS,
  type Attachment,
  type ConversationPriority,
  type ConversationStatus,
  type MacroReply,
  type SlaPolicy,
  type SupportChannel,
  type SupportConversation,
  type SupportMessage,
} from "@/lib/support-store";

type ChannelConfig = {
  id: string;
  type: SupportChannel;
  label: string;
  connected: boolean;
  account: string;
};

const CHANNEL_ICONS: Record<string, typeof MessageSquare> = {
  whatsapp: Phone,
  whatsapp2: Phone,
  whatsapp3: Phone,
  webchat: Globe,
  lety: Bot,
  email: Mail,
  instagram: Instagram,
  facebook: Facebook,
  linkedin: Linkedin,
  x: MessageSquare,
  quora: MessageSquare,
  reddit: MessageSquare,
  telegram: Send,
  tiktok: MessageSquare,
  gmail: Mail,
  sms: MessageSquare,
};

const CHANNEL_COLORS: Record<string, string> = {
  whatsapp: "text-green-700 bg-green-50 dark:bg-green-950/60 dark:text-green-300",
  whatsapp2: "text-green-700 bg-green-100 dark:bg-green-950/60 dark:text-green-300",
  whatsapp3: "text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300",
  webchat: "text-blue-700 bg-blue-50 dark:bg-blue-950/60 dark:text-blue-300",
  lety: "text-violet-700 bg-violet-50 dark:bg-violet-950/60 dark:text-violet-300",
  email: "text-blue-700 bg-blue-50 dark:bg-blue-950/60 dark:text-blue-300",
  instagram: "text-pink-700 bg-pink-50 dark:bg-pink-950/60 dark:text-pink-300",
  facebook: "text-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-300",
  linkedin: "text-sky-700 bg-sky-50 dark:bg-sky-950/60 dark:text-sky-300",
  x: "text-foreground bg-muted",
  quora: "text-red-700 bg-red-50 dark:bg-red-950/60 dark:text-red-300",
  reddit: "text-orange-700 bg-orange-50 dark:bg-orange-950/60 dark:text-orange-300",
  telegram: "text-cyan-700 bg-cyan-50 dark:bg-cyan-950/60 dark:text-cyan-300",
  tiktok: "text-foreground bg-muted",
  gmail: "text-red-600 bg-red-50 dark:bg-red-950/60 dark:text-red-300",
  sms: "text-muted-foreground bg-muted",
};

const CHANNEL_LABELS: Record<string, string> = {
  whatsapp: "WhatsApp",
  whatsapp2: "WhatsApp 2",
  whatsapp3: "WhatsApp 3",
  webchat: "Live Chat Web",
  lety: "Lety.ai",
  email: "Email",
  instagram: "Instagram",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  x: "X (Twitter)",
  quora: "Quora",
  reddit: "Reddit",
  telegram: "Telegram",
  tiktok: "TikTok",
  gmail: "Gmail",
  sms: "SMS",
};

const SEED_CHANNELS: ChannelConfig[] = [
  { id: "ch1", type: "whatsapp", label: "WhatsApp Business (Principal)", connected: false, account: "" },
  { id: "ch_web", type: "webchat", label: "Widget Chat en Vivo (Web)", connected: true, account: "Integrado en CRM" },
  { id: "ch_lety", type: "lety", label: "Lety.ai (Agentes IA)", connected: true, account: "API y Webhook listos" },
  { id: "ch2", type: "whatsapp2", label: "WhatsApp Business (Línea 2)", connected: false, account: "" },
  { id: "ch4", type: "email", label: "Correo electrónico", connected: false, account: "" },
  { id: "ch5", type: "instagram", label: "Instagram DM", connected: false, account: "" },
  { id: "ch6", type: "facebook", label: "Facebook Messenger", connected: false, account: "" },
  { id: "ch7", type: "linkedin", label: "LinkedIn Messages", connected: false, account: "" },
  { id: "ch11", type: "telegram", label: "Telegram Bot", connected: false, account: "" },
];

const nowIso = () => new Date().toISOString();
const minutesAgoIso = (m: number) => new Date(Date.now() - m * 60000).toISOString();

const SEED_CONVERSATIONS: SupportConversation[] = [
  {
    id: "cv1",
    contactName: "Carlos Ruiz",
    phone: "+52 55 1234 5678",
    channel: "whatsapp",
    lastMessage: "Perfecto, les envío la propuesta",
    unread: 2,
    aiEnabled: true,
    status: "open",
    priority: "high",
    assignee: "Camilo Rivera",
    team: "Ventas",
    tags: ["En negociación"],
    createdAt: minutesAgoIso(45),
    firstResponseAt: minutesAgoIso(40),
    messages: [
      { id: "m1", direction: "in", text: "Hola, quisiera información sobre el plan Enterprise", timestamp: "10:30", channel: "whatsapp" },
      { id: "m2", direction: "out", text: "¡Hola Carlos! El plan Enterprise incluye acceso ilimitado y soporte dedicado.", timestamp: "10:32", aiGenerated: true, channel: "whatsapp" },
      { id: "m3", direction: "in", text: "¿Cuál es el precio?", timestamp: "10:35", channel: "whatsapp" },
      { id: "m4", direction: "out", text: "El plan tiene un costo de $85,000 USD anuales con soporte prioritario.", timestamp: "10:36", aiGenerated: true, channel: "whatsapp" },
      { id: "m5", direction: "in", text: "Perfecto, les envío la propuesta", timestamp: "10:45", channel: "whatsapp" },
    ],
    reminders: [{ id: "r1", text: "Seguimiento propuesta Enterprise", date: "2026-12-20", done: false }],
  },
  {
    id: "cv2",
    contactName: "María García",
    phone: "maria@loginext.io",
    channel: "email",
    lastMessage: "¿Podemos agendar una demo?",
    unread: 1,
    aiEnabled: false,
    status: "pending",
    priority: "normal",
    assignee: "Ana López",
    team: "Ventas",
    tags: ["Reunión"],
    createdAt: minutesAgoIso(95),
    firstResponseAt: null,
    messages: [
      { id: "m6", direction: "in", text: "Buenos días, vi su producto en una conferencia", timestamp: "09:15", channel: "email" },
      { id: "m7", direction: "out", text: "¡Buenos días María! ¿En qué puedo ayudarla?", timestamp: "09:20", channel: "email" },
      { id: "m8", direction: "in", text: "¿Podemos agendar una demo?", timestamp: "09:25", channel: "email" },
    ],
    reminders: [],
  },
  {
    id: "cv3",
    contactName: "Roberto Méndez",
    phone: "@roberto.mz",
    channel: "instagram",
    lastMessage: "Vi su última publicación, me interesa",
    unread: 1,
    aiEnabled: true,
    status: "open",
    priority: "urgent",
    assignee: "",
    team: "Soporte",
    tags: ["Nuevo lead"],
    createdAt: minutesAgoIso(22),
    firstResponseAt: null,
    messages: [
      { id: "m9", direction: "in", text: "Vi su última publicación, me interesa", timestamp: "Hace 22m", channel: "instagram" },
    ],
    reminders: [],
  },
  {
    id: "cv4",
    contactName: "Ana Torres",
    phone: "linkedin.com/in/anatorres",
    channel: "linkedin",
    lastMessage: "Me gustaría agendar una reunión",
    unread: 0,
    aiEnabled: false,
    status: "resolved",
    priority: "normal",
    assignee: "Juan Pérez",
    team: "Ventas",
    tags: ["Seguimiento"],
    createdAt: minutesAgoIso(360),
    firstResponseAt: minutesAgoIso(340),
    resolvedAt: minutesAgoIso(120),
    csat: { rating: 5, comment: "Muy buena atención y respuesta rápida.", submittedAt: minutesAgoIso(100) },
    messages: [
      { id: "m10", direction: "in", text: "Hola, vi su perfil y me interesa su servicio de consultoría", timestamp: "Ayer", channel: "linkedin" },
      { id: "m11", direction: "out", text: "¡Hola Ana! Con gusto, ¿en qué área necesitas apoyo?", timestamp: "Ayer", channel: "linkedin" },
      { id: "m12", direction: "in", text: "Me gustaría agendar una reunión", timestamp: "Hoy", channel: "linkedin" },
    ],
    reminders: [],
  },
];

type StatusFilter = "all" | "open" | "pending" | "snoozed" | "resolved" | "unassigned";

export default function InboxPreviewPage() {
  const [conversations, setConversations] = useState<SupportConversation[]>([]);
  const [channels, setChannels] = useState<ChannelConfig[]>([]);
  const [macros, setMacros] = useState<MacroReply[]>([]);
  const [crmTags, setCrmTags] = useState<CrmTag[]>([]);
  const [slaPolicies, setSlaPolicies] = useState<SlaPolicy[]>([]);
  const [csatEnabled, setCsatEnabled] = useState(true);
  const [csatQuestion, setCsatQuestion] = useState("¿Qué tan satisfecho quedaste con nuestra atención?");
  const [active, setActive] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [channelFilter, setChannelFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState("all");
  const [inboxSearch, setInboxSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(25);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Composer state
  const [newMsg, setNewMsg] = useState("");
  const [replyMode, setReplyMode] = useState<"reply" | "internal">("reply");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [showMacros, setShowMacros] = useState(false);

  // Panels & popovers
  const [showDetails, setShowDetails] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [showSnooze, setShowSnooze] = useState(false);
  const [showConnect, setShowConnect] = useState(false);
  const [connectingChannel, setConnectingChannel] = useState<string | null>(null);
  const [connectInput, setConnectInput] = useState("");
  const [showReminders, setShowReminders] = useState(false);
  const [showNewConvo, setShowNewConvo] = useState(false);
  const [newConvoForm, setNewConvoForm] = useState({ name: "", phone: "", channel: "whatsapp" as SupportChannel, priority: "normal" as ConversationPriority });
  const [newReminder, setNewReminder] = useState({ text: "", date: "" });
  const [newAttr, setNewAttr] = useState({ key: "", value: "" });
  const [toast, setToast] = useState("");
  const [syncingGmail, setSyncingGmail] = useState(false);
  const [gmailBanner, setGmailBanner] = useState<{ kind: "nokey" | "error"; text: string } | null>(null);
  const pathname = usePathname() || "";
  const settingsHref = pathname.startsWith("/preview") ? "/preview/settings/integrations" : "/settings/integrations";

  // CSAT manual feedback simulation on resolved chat
  const [csatDraftRating, setCsatDraftRating] = useState(5);
  const [csatDraftComment, setCsatDraftComment] = useState("");

  // AI Copilot
  const [showCopilot, setShowCopilot] = useState(false);
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotOutput, setCopilotOutput] = useState("");
  const [copilotError, setCopilotError] = useState("");

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 1280) {
      setShowDetails(true);
    }
    const loadAll = () => {
      const convos = loadFromStorage<SupportConversation[]>("inbox_conversations", SEED_CONVERSATIONS).map(normalizeConversation);
      setConversations(convos);
      const chs = loadFromStorage<ChannelConfig[]>("inbox_channels", SEED_CHANNELS);
      if (!chs.some((c) => c.type === "webchat")) {
        const withWeb = [{ id: "ch_web", type: "webchat" as const, label: "Widget Chat en Vivo (Web)", connected: true, account: "Integrado en CRM" }, ...chs];
        setChannels(withWeb);
        saveToStorage("inbox_channels", withWeb);
      } else {
        setChannels(chs);
      }
      setMacros(loadMacros());
      setCrmTags(loadTags());
      setSlaPolicies(loadSlaPolicies());
      const csatCfg = loadCsatConfig();
      setCsatEnabled(csatCfg.enabled);
      setCsatQuestion(csatCfg.question);
    };
    loadAll();

    const onStorage = (e: Event) => {
      const detail = (e as CustomEvent<{ key?: string }>).detail;
      if (!detail || ["inbox_conversations", "quick_replies", "crm_tags", "support_sla_policies", "support_csat_config"].includes(detail.key || "")) {
        loadAll();
      }
    };
    window.addEventListener("localrank-storage", onStorage);
    const timer = setInterval(() => setNowMs(Date.now()), 60000);
    return () => {
      window.removeEventListener("localrank-storage", onStorage);
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowConnect(false);
        setShowSnooze(false);
        setShowMacros(false);
        setShowCopilot(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [active, conversations.length]);

  useEffect(() => {
    const compute = () => {
      const meta = loadSyncMeta();
      if (!getSavedComposioKey()) {
        setGmailBanner({
          kind: "nokey",
          text: "Para ver tus correos aquí, guarda tu API key de Composio en Ajustes → Conectores (pega la clave y pulsa «Validar con Composio»).",
        });
      } else if (meta.gmailError) {
        setGmailBanner({ kind: "error", text: `No se pudo sincronizar Gmail: ${meta.gmailError}` });
      } else {
        setGmailBanner(null);
      }
    };
    compute();
    const onStorage = (e: Event) => {
      const key = (e as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || key === "composio_sync_meta" || key === "crm_integrations") compute();
    };
    window.addEventListener("localrank-storage", onStorage);
    return () => window.removeEventListener("localrank-storage", onStorage);
  }, []);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  }

  async function syncGmail() {
    setSyncingGmail(true);
    try {
      const r = await syncGmailToInbox();
      if (r.ok) notify(r.added > 0 ? `📧 ${r.added} correo(s) nuevo(s) desde Gmail` : "📧 Gmail al día, sin correos nuevos");
      else if (r.needsKey) notify("⚠️ Guarda tu API key de Composio en Ajustes → Integraciones");
      else notify(`⚠️ Gmail: ${r.error || "no se pudo sincronizar"}`);
    } catch {
      notify("⚠️ Error de red al sincronizar Gmail");
    } finally {
      setSyncingGmail(false);
    }
  }

  function saveConvos(u: SupportConversation[]) {
    setConversations(u);
    saveToStorage("inbox_conversations", u);
  }

  function saveChannels(u: ChannelConfig[]) {
    setChannels(u);
    saveToStorage("inbox_channels", u);
  }

  function patchConvo(id: string, fn: (c: SupportConversation) => SupportConversation) {
    saveConvos(conversations.map((c) => (c.id === id ? fn(c) : c)));
  }

  const activeConvo = conversations.find((c) => c.id === active) || null;
  const connectedCount = channels.filter((c) => c.connected).length;
  const allReminders = conversations.flatMap((c) =>
    c.reminders.filter((r) => !r.done).map((r) => ({ ...r, convoName: c.contactName, convoId: c.id }))
  );

  const counts = {
    all: conversations.length,
    open: conversations.filter((c) => (c.status || "open") === "open").length,
    pending: conversations.filter((c) => c.status === "pending").length,
    snoozed: conversations.filter((c) => c.status === "snoozed").length,
    resolved: conversations.filter((c) => c.status === "resolved").length,
    unassigned: conversations.filter((c) => !c.assignee && c.status !== "resolved").length,
  };

  const filteredConvos = conversations.filter((c) => {
    if (statusFilter === "unassigned" && (c.assignee || c.status === "resolved")) return false;
    if (statusFilter !== "all" && statusFilter !== "unassigned" && (c.status || "open") !== statusFilter) return false;
    if (channelFilter !== "all" && c.channel !== channelFilter) return false;
    if (tagFilter !== "all" && !(c.tags || []).includes(tagFilter)) return false;
    if (inboxSearch.trim()) {
      const q = inboxSearch.toLowerCase();
      return (
        c.contactName.toLowerCase().includes(q) ||
        c.lastMessage.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    }
    return true;
  });
  const visibleConvos = filteredConvos.slice(0, visibleCount);

  function sendMessage(overrideText?: string, forceInternal?: boolean) {
    const textToSend = overrideText !== undefined ? overrideText : newMsg;
    if (!textToSend.trim() && attachments.length === 0) return;
    if (!activeConvo) return;
    const isInternal = forceInternal !== undefined ? forceInternal : replyMode === "internal";
    const now = new Date();
    const msg: SupportMessage = {
      id: generateId(),
      direction: "out",
      text: textToSend.trim(),
      timestamp: now.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }),
      createdAt: now.toISOString(),
      attachments: attachments.length > 0 && !isInternal ? [...attachments] : undefined,
      isInternal,
      author: "Demo User",
    };

    patchConvo(activeConvo.id, (c) => ({
      ...c,
      messages: [...c.messages, msg],
      lastMessage: isInternal ? c.lastMessage : (msg.text || `${attachments.length} archivo(s)`),
      firstResponseAt: !isInternal && !c.firstResponseAt ? now.toISOString() : c.firstResponseAt,
    }));

    if (isInternal) {
      appendAuditLog({
        type: "support",
        user: "Demo User",
        action: "Nota interna añadida",
        detail: `${activeConvo.contactName}: ${msg.text.slice(0, 80)}`,
        target: "Bandeja",
        status: "info",
      });
      notify("Nota interna guardada (el cliente no la ve)");
    }

    if (overrideText === undefined) {
      setNewMsg("");
      setAttachments([]);
    }
  }

  function applyMacro(macro: MacroReply) {
    if (!activeConvo) return;
    const vars = {
      nombre: activeConvo.contactName.split(" ")[0] || activeConvo.contactName,
      agente: activeConvo.assignee || "Demo User",
      empresa: "LocalRank",
      canal: CHANNEL_LABELS[activeConvo.channel] || activeConvo.channel,
    };
    const interpolated = interpolateTemplate(macro.body, vars);
    const now = new Date();
    const actions = macro.actions || {};

    const newMessage: SupportMessage | null = interpolated.trim()
      ? {
          id: generateId(),
          direction: "out",
          text: interpolated,
          timestamp: now.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }),
          createdAt: now.toISOString(),
          author: "Demo User",
        }
      : null;

    patchConvo(activeConvo.id, (c) => {
      const mergedTags = actions.addTags?.length
        ? Array.from(new Set([...(c.tags || []), ...actions.addTags]))
        : c.tags || [];
      const nextStatus: ConversationStatus =
        actions.snoozeMinutes && actions.snoozeMinutes > 0
          ? "snoozed"
          : (actions.setStatus || c.status || "open");
      return {
        ...c,
        messages: newMessage ? [...c.messages, newMessage] : c.messages,
        lastMessage: newMessage ? newMessage.text : c.lastMessage,
        firstResponseAt: newMessage && !c.firstResponseAt ? now.toISOString() : c.firstResponseAt,
        status: nextStatus,
        resolvedAt: nextStatus === "resolved" ? now.toISOString() : nextStatus === "open" ? null : c.resolvedAt,
        snoozedUntil:
          actions.snoozeMinutes && actions.snoozeMinutes > 0
            ? new Date(Date.now() + actions.snoozeMinutes * 60000).toISOString()
            : nextStatus !== "snoozed"
            ? null
            : c.snoozedUntil,
        priority: actions.setPriority || c.priority || "normal",
        assignee: actions.assignTo || c.assignee,
        team: actions.assignTeam || c.team,
        tags: mergedTags,
      };
    });

    // Incrementar contador de uso real de la macro
    const nextMacros = macros.map((m) => (m.id === macro.id ? { ...m, usageCount: (m.usageCount || 0) + 1 } : m));
    setMacros(nextMacros);
    saveToStorage("quick_replies", nextMacros);

    appendAuditLog({
      type: "support",
      user: "Demo User",
      action: `Macro aplicada: ${macro.shortcut}`,
      detail: `${macro.title} -> ${activeConvo.contactName}`,
      target: "Macros",
      status: "success",
    });

    setShowMacros(false);
    setNewMsg("");
    notify(`Macro ${macro.shortcut} aplicada`);
  }

  function setStatus(convo: SupportConversation, nextStatus: ConversationStatus, snoozedUntil: string | null = null) {
    const now = nowIso();
    patchConvo(convo.id, (c) => ({
      ...c,
      status: nextStatus,
      snoozedUntil: nextStatus === "snoozed" ? snoozedUntil : null,
      resolvedAt: nextStatus === "resolved" ? now : nextStatus === "open" ? null : c.resolvedAt,
    }));
    appendAuditLog({
      type: "support",
      user: "Demo User",
      action: `Estado cambiado a ${STATUS_META[nextStatus].label}`,
      detail: convo.contactName,
      target: "Bandeja",
      status: nextStatus === "resolved" ? "success" : "info",
    });
    setShowSnooze(false);
    notify(nextStatus === "resolved" ? "Conversación resuelta" : `Estado: ${STATUS_META[nextStatus].label}`);
  }

  function snoozeFor(convo: SupportConversation, minutes: number, label: string) {
    const until = new Date(Date.now() + minutes * 60000).toISOString();
    setStatus(convo, "snoozed", until);
    notify(`Pospuesta: ${label}`);
  }

  function runAutoRoute(convo: SupportConversation) {
    const result = applyRoutingRules(convo, conversations);
    if (!result) {
      notify("Ninguna regla activa coincidió con este chat");
      return;
    }
    patchConvo(convo.id, (c) => ({
      ...c,
      assignee: result.assignee,
      team: result.team || c.team,
    }));
    appendAuditLog({
      type: "workflow",
      user: "Sistema",
      action: "Asignación automática ejecutada",
      detail: `${convo.contactName} -> ${result.assignee} (regla: "${result.ruleName}")`,
      target: "Lead Routing",
      status: "success",
    });
    notify(`Asignado a ${result.assignee} (${result.ruleName})`);
  }

  function toggleTagOnConvo(convo: SupportConversation, tagName: string) {
    const current = convo.tags || [];
    const next = current.includes(tagName) ? current.filter((t) => t !== tagName) : [...current, tagName];
    patchConvo(convo.id, (c) => ({ ...c, tags: next }));
  }

  function submitCsat(convo: SupportConversation) {
    patchConvo(convo.id, (c) => ({
      ...c,
      csat: {
        rating: csatDraftRating,
        comment: csatDraftComment.trim() || undefined,
        submittedAt: nowIso(),
      },
    }));
    appendAuditLog({
      type: "support",
      user: convo.contactName,
      action: `CSAT recibido: ${csatDraftRating}/5`,
      detail: csatDraftComment.trim() || "Sin comentario",
      target: "CSAT",
      status: csatDraftRating >= 4 ? "success" : "info",
    });
    setCsatDraftComment("");
    notify(`Calificación ${csatDraftRating}/5 registrada`);
  }

  async function runCopilot(mode: "summary" | "draft") {
    if (!activeConvo) return;
    setShowCopilot(true);
    setCopilotLoading(true);
    setCopilotError("");
    setCopilotOutput("");

    const thread = activeConvo.messages
      .slice(-12)
      .map((m) => `${m.isInternal ? "[NOTA INTERNA]" : m.direction === "in" ? "Cliente" : "Agente"}: ${m.text}`)
      .join("\n");

    const articles = loadHelpArticles()
      .filter((a) => a.published)
      .slice(0, 4)
      .map((a) => `- ${a.title}: ${a.content.slice(0, 180)}`)
      .join("\n");

    const prompt =
      mode === "summary"
        ? `Resume en español en máximo 3 viñetas claras esta conversación de soporte, indicando qué necesita el cliente y el siguiente paso recomendado.\n\nCONVERSACIÓN:\n${thread}`
        : `Redacta en español una respuesta breve, cordial y útil para el cliente usando esta conversación y los artículos del Centro de Ayuda cuando aplique. No uses guiones largos.\n\nARTÍCULOS DEL CENTRO DE AYUDA:\n${articles || "Ninguno"}\n\nCONVERSACIÓN:\n${thread}`;

    try {
      const result = await callAI([
        { role: "system", content: "Eres el copiloto de soporte de LocalRank CRM. Responde en español, directo y sin guiones largos." },
        { role: "user", content: prompt },
      ]);
      if (result.startsWith("[Error IA]")) {
        setCopilotError(result);
        // Respaldo útil local basado en el hilo real
        const lastInbound = [...activeConvo.messages].reverse().find((m) => m.direction === "in")?.text || "";
        if (mode === "summary") {
          setCopilotOutput(`Resumen local (sin IA configurada):\n- Contacto: ${activeConvo.contactName} (${CHANNEL_LABELS[activeConvo.channel]})\n- Estado: ${STATUS_META[activeConvo.status || "open"].label} | ${activeConvo.messages.length} mensajes\n- Último mensaje del cliente: "${lastInbound}"`);
        } else {
          setCopilotOutput(`Hola ${activeConvo.contactName.split(" ")[0]}, gracias por tu mensaje. Revisamos tu consulta ("${lastInbound.slice(0, 80)}") y en breve te confirmamos los detalles.`);
        }
      } else {
        setCopilotOutput(result);
      }
    } catch {
      setCopilotError("No se pudo conectar con el proveedor de IA. Revisa Ajustes > Proveedores de IA.");
    } finally {
      setCopilotLoading(false);
    }
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files) return;
    const newFiles: Attachment[] = Array.from(files).map((f) => ({
      id: generateId(),
      name: f.name,
      size: f.size < 1024 ? `${f.size}B` : f.size < 1048576 ? `${(f.size / 1024).toFixed(1)}KB` : `${(f.size / 1048576).toFixed(1)}MB`,
      type: f.type.split("/")[0] || "file",
    }));
    setAttachments((prev) => [...prev, ...newFiles]);
    e.target.value = "";
  }

  function toggleChannel(channelId: string, account: string) {
    saveChannels(channels.map((c) => (c.id === channelId ? { ...c, connected: !c.connected, account } : c)));
  }

  function addConversation() {
    if (!newConvoForm.name.trim()) return;
    let convo: SupportConversation = {
      id: generateId(),
      contactName: newConvoForm.name.trim(),
      phone: newConvoForm.phone.trim(),
      channel: newConvoForm.channel,
      lastMessage: "",
      unread: 0,
      messages: [],
      aiEnabled: true,
      reminders: [],
      status: "open",
      priority: newConvoForm.priority,
      assignee: "",
      team: "",
      tags: [],
      createdAt: nowIso(),
      firstResponseAt: null,
      resolvedAt: null,
      csat: null,
      customAttributes: {},
    };
    const routed = applyRoutingRules(convo, conversations);
    if (routed) {
      convo = { ...convo, assignee: routed.assignee, team: routed.team || convo.team };
    }
    saveConvos([convo, ...conversations]);
    setActive(convo.id);
    setShowNewConvo(false);
    setNewConvoForm({ name: "", phone: "", channel: "whatsapp", priority: "normal" });
    appendAuditLog({
      type: "support",
      user: "Demo User",
      action: "Conversación creada",
      detail: routed ? `${convo.contactName} (auto-asignado a ${routed.assignee})` : convo.contactName,
      target: "Bandeja",
      status: "info",
    });
    if (routed) notify(`Creada y asignada a ${routed.assignee}`);
  }

  function deleteConversation(id: string) {
    const target = conversations.find((c) => c.id === id);
    saveConvos(conversations.filter((c) => c.id !== id));
    if (active === id) setActive(null);
    if (target) {
      appendAuditLog({
        type: "support",
        user: "Demo User",
        action: "Conversación eliminada",
        detail: target.contactName,
        target: "Bandeja",
        status: "info",
      });
    }
  }

  function addConvoReminder(convoId: string) {
    if (!newReminder.text.trim()) return;
    patchConvo(convoId, (c) => ({
      ...c,
      reminders: [...c.reminders, { id: generateId(), text: newReminder.text.trim(), date: newReminder.date || "Sin fecha", done: false }],
    }));
    setNewReminder({ text: "", date: "" });
  }

  function toggleConvoReminder(convoId: string, remId: string) {
    patchConvo(convoId, (c) => ({
      ...c,
      reminders: c.reminders.map((r) => (r.id === remId ? { ...r, done: !r.done } : r)),
    }));
  }

  function addCustomAttr(convo: SupportConversation) {
    if (!newAttr.key.trim() || !newAttr.value.trim()) return;
    patchConvo(convo.id, (c) => ({
      ...c,
      customAttributes: { ...(c.customAttributes || {}), [newAttr.key.trim()]: newAttr.value.trim() },
    }));
    setNewAttr({ key: "", value: "" });
  }

  function removeCustomAttr(convo: SupportConversation, key: string) {
    patchConvo(convo.id, (c) => {
      const next = { ...(c.customAttributes || {}) };
      delete next[key];
      return { ...c, customAttributes: next };
    });
  }

  const activeSla = activeConvo ? computeSlaStatus(activeConvo, slaPolicies, nowMs) : null;
  const matchingMacros = newMsg.startsWith("/")
    ? macros.filter((m) => m.shortcut.toLowerCase().includes(newMsg.toLowerCase()) || m.title.toLowerCase().includes(newMsg.toLowerCase()))
    : macros;

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        {/* Lista de conversaciones (100% en móvil/tablet si no hay chat abierto) */}
        <div className={`${activeConvo ? "hidden lg:flex" : "flex"} w-full lg:w-80 shrink-0 flex-col border-r bg-card`}>
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h1 className="font-semibold text-sm">Bandeja Unificada</h1>
            <div className="flex items-center gap-1">
              <Link
                href="/preview/omnichannel"
                className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                title="Resumen por canal"
              >
                <Activity className="h-4 w-4" />
              </Link>
              <button
                onClick={() => setShowCalendar((v) => !v)}
                className={`rounded p-1.5 ${showCalendar ? "bg-brand-tint text-brand" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                title="Calendario"
                aria-label="Calendario"
                aria-pressed={showCalendar}
              >
                <CalendarDays className="h-4 w-4" />
              </button>
              <button
                onClick={() => void syncGmail()}
                disabled={syncingGmail}
                className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                title="Sincronizar Gmail (Composio)"
                aria-label="Sincronizar Gmail"
              >
                <RefreshCw className={`h-4 w-4 ${syncingGmail ? "animate-spin" : ""}`} />
              </button>
              <button
                onClick={() => setShowReminders(!showReminders)}
                className={`relative rounded p-1.5 ${showReminders ? "bg-amber-100 text-amber-800" : "hover:bg-muted text-muted-foreground"}`}
                title="Recordatorios"
              >
                <Bell className="h-4 w-4" />
                {allReminders.length > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-amber-500 px-0.5 text-[9px] font-bold text-white">
                    {allReminders.length}
                  </span>
                )}
              </button>
              <button
                onClick={() => setShowConnect(true)}
                className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium ${connectedCount > 0 ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300" : "bg-muted text-muted-foreground"}`}
              >
                {connectedCount > 0 ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                {connectedCount}
              </button>
              <button
                onClick={() => setShowNewConvo(!showNewConvo)}
                className="rounded p-1.5 hover:bg-muted text-muted-foreground"
                title="Nueva conversación"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {gmailBanner && (
            <div className="flex items-start gap-2 border-b bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
              <span className="min-w-0 flex-1 break-words">📧 {gmailBanner.text}</span>
              {gmailBanner.kind === "nokey" ? (
                <Link href={settingsHref} className="shrink-0 font-semibold underline">
                  Configurar
                </Link>
              ) : (
                <button onClick={() => void syncGmail()} disabled={syncingGmail} className="shrink-0 font-semibold underline disabled:opacity-50">
                  Reintentar
                </button>
              )}
            </div>
          )}

          {/* Tabs de estado */}
          <div className="flex flex-wrap gap-1 border-b px-3 py-2">
            {([
              ["all", "Todas", counts.all],
              ["open", "Abiertas", counts.open],
              ["pending", "Pend.", counts.pending],
              ["snoozed", "Posp.", counts.snoozed],
              ["resolved", "Res.", counts.resolved],
              ["unassigned", "Sin asig.", counts.unassigned],
            ] as [StatusFilter, string, number][]).map(([key, label, count]) => (
              <button
                key={key}
                onClick={() => setStatusFilter(key)}
                className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${statusFilter === key ? "bg-brand text-white" : "bg-muted/60 text-muted-foreground hover:bg-muted"}`}
              >
                {label} <span className="opacity-75">{count}</span>
              </button>
            ))}
          </div>

          {/* Filtros de búsqueda, canal y etiqueta */}
          <div className="border-b px-3 py-2 space-y-1.5">
            <input
              value={inboxSearch}
              onChange={(e) => { setInboxSearch(e.target.value); setVisibleCount(25); }}
              placeholder="Buscar contacto, mensaje o etiqueta..."
              className="w-full rounded border bg-background px-2 py-1.5 text-xs focus:border-brand focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                className="rounded border bg-background px-1.5 py-1 text-[11px]"
              >
                <option value="all">Todos los canales</option>
                {Object.entries(CHANNEL_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <select
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                className="rounded border bg-background px-1.5 py-1 text-[11px]"
              >
                <option value="all">Todas las etiquetas</option>
                {crmTags.map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}
              </select>
            </div>
          </div>

          {/* Recordatorios */}
          {showReminders && (
            <div className="border-b bg-amber-50/70 dark:bg-amber-950/30 p-3 max-h-40 overflow-y-auto">
              <h4 className="text-[11px] font-semibold uppercase text-amber-800 dark:text-amber-300 mb-2">Recordatorios pendientes</h4>
              {allReminders.length === 0 ? (
                <p className="text-xs text-muted-foreground">Sin recordatorios pendientes</p>
              ) : (
                <div className="space-y-1.5">
                  {allReminders.map((r) => (
                    <div key={r.id} className="flex items-center gap-2 text-xs">
                      <input type="checkbox" checked={r.done} onChange={() => toggleConvoReminder(r.convoId, r.id)} />
                      <span className="flex-1 truncate">
                        <strong>{r.text}</strong> ({r.convoName})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Nueva conversación */}
          {showNewConvo && (
            <div className="border-b bg-muted/30 p-3 space-y-2">
              <input value={newConvoForm.name} onChange={(e) => setNewConvoForm({ ...newConvoForm, name: e.target.value })} placeholder="Nombre *" className="w-full rounded border bg-background px-2 py-1.5 text-xs focus:border-brand focus:outline-none" />
              <input value={newConvoForm.phone} onChange={(e) => setNewConvoForm({ ...newConvoForm, phone: e.target.value })} placeholder="Teléfono / email / @usuario" className="w-full rounded border bg-background px-2 py-1.5 text-xs focus:border-brand focus:outline-none" />
              <div className="grid grid-cols-2 gap-1.5">
                <select value={newConvoForm.channel} onChange={(e) => setNewConvoForm({ ...newConvoForm, channel: e.target.value as SupportChannel })} className="rounded border bg-background px-2 py-1.5 text-xs">
                  {Object.entries(CHANNEL_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <select value={newConvoForm.priority} onChange={(e) => setNewConvoForm({ ...newConvoForm, priority: e.target.value as ConversationPriority })} className="rounded border bg-background px-2 py-1.5 text-xs">
                  {Object.entries(PRIORITY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
              <div className="flex gap-2">
                <button onClick={addConversation} className="rounded bg-brand px-3 py-1 text-xs font-medium text-white hover:bg-brand-hover">Crear</button>
                <button onClick={() => setShowNewConvo(false)} className="rounded border px-3 py-1 text-xs hover:bg-muted">Cancelar</button>
              </div>
            </div>
          )}

          {/* Lista */}
          <div className="flex-1 overflow-y-auto">
            {visibleConvos.map((convo) => {
              const Icon = CHANNEL_ICONS[convo.channel] || MessageSquare;
              const color = CHANNEL_COLORS[convo.channel] || "text-muted-foreground bg-muted";
              const sla = computeSlaStatus(convo, slaPolicies, nowMs);
              const st = STATUS_META[convo.status || "open"];
              return (
                <div
                  key={convo.id}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      setActive(convo.id);
                      patchConvo(convo.id, (c) => ({ ...c, unread: 0 }));
                    }
                  }}
                  onClick={() => {
                    setActive(convo.id);
                    patchConvo(convo.id, (c) => ({ ...c, unread: 0 }));
                  }}
                  className={`group flex cursor-pointer items-start gap-2.5 border-b px-3 py-3 transition-colors ${active === convo.id ? "bg-brand-tint" : "hover:bg-muted/40"}`}
                >
                  <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${color}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-sm font-medium truncate">{convo.contactName}</span>
                      {convo.unread > 0 && (
                        <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">
                          {convo.unread}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">{convo.lastMessage || "Sin mensajes"}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${st.className}`}>{st.label}</span>
                      {sla.state === "breached" && <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-800 dark:bg-red-950/60 dark:text-red-300">SLA vencido</span>}
                      {sla.state === "at_risk" && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">SLA riesgo</span>}
                      {convo.assignee && <span className="truncate max-w-[90px] text-[10px] text-muted-foreground">{convo.assignee.split(" ")[0]}</span>}
                    </div>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); deleteConversation(convo.id); }}
                    className="opacity-0 group-hover:opacity-100 rounded p-1 text-muted-foreground hover:text-red-500"
                    aria-label="Eliminar conversación"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
            {filteredConvos.length > visibleCount && (
              <button onClick={() => setVisibleCount((v) => v + 20)} className="w-full py-2 text-xs text-brand hover:bg-muted font-medium">
                Cargar más ({filteredConvos.length - visibleCount} restantes)
              </button>
            )}
            {filteredConvos.length === 0 && (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No hay conversaciones en este filtro.
              </div>
            )}
          </div>
        </div>

        {/* Área del chat */}
        {activeConvo ? (
          <div className="flex min-w-0 flex-1 flex-col">
            {/* Header con controles de mesa de soporte */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-card px-3 sm:px-4 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  onClick={() => setActive(null)}
                  className="lg:hidden flex h-8 w-8 shrink-0 items-center justify-center rounded-md border hover:bg-muted"
                  aria-label="Volver a la lista de conversaciones"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${CHANNEL_COLORS[activeConvo.channel]}`}>
                  {(() => { const I = CHANNEL_ICONS[activeConvo.channel] || MessageSquare; return <I className="h-4 w-4" />; })()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold truncate">{activeConvo.contactName}</p>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${STATUS_META[activeConvo.status || "open"].className}`}>
                      {STATUS_META[activeConvo.status || "open"].label}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {activeConvo.phone} · {CHANNEL_LABELS[activeConvo.channel] || activeConvo.channel}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {activeSla && activeSla.state !== "none" && (
                  <span
                    className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      activeSla.state === "breached"
                        ? "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300"
                        : activeSla.state === "at_risk"
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                        : activeSla.state === "met"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    <ShieldAlert className="h-3 w-3" />
                    {activeSla.label}
                  </span>
                )}

                <select
                  value={activeConvo.priority || "normal"}
                  onChange={(e) => patchConvo(activeConvo.id, (c) => ({ ...c, priority: e.target.value as ConversationPriority }))}
                  className="rounded border bg-background px-2 py-1 text-xs"
                  aria-label="Prioridad"
                >
                  {Object.entries(PRIORITY_META).map(([k, v]) => <option key={k} value={k}>Prioridad: {v.label}</option>)}
                </select>

                <button
                  onClick={() => runAutoRoute(activeConvo)}
                  className="flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-muted"
                  title="Ejecutar reglas de Lead Routing"
                >
                  <UserCheck className="h-3.5 w-3.5 text-brand" />Auto-asignar
                </button>

                <div className="relative">
                  <button
                    onClick={() => setShowSnooze(!showSnooze)}
                    className="flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-muted"
                  >
                    <AlarmClock className="h-3.5 w-3.5" />Posponer
                  </button>
                  {showSnooze && (
                    <div className="absolute left-0 sm:left-auto sm:right-0 top-9 z-30 w-44 rounded-lg border bg-card p-1.5 shadow-lg">
                      <button onClick={() => snoozeFor(activeConvo, 60, "1 hora")} className="block w-full rounded px-2.5 py-1.5 text-left text-xs hover:bg-muted">En 1 hora</button>
                      <button onClick={() => snoozeFor(activeConvo, 180, "3 horas")} className="block w-full rounded px-2.5 py-1.5 text-left text-xs hover:bg-muted">En 3 horas</button>
                      <button onClick={() => snoozeFor(activeConvo, 1440, "Mañana")} className="block w-full rounded px-2.5 py-1.5 text-left text-xs hover:bg-muted">Mañana (24h)</button>
                      <button onClick={() => snoozeFor(activeConvo, 10080, "Próxima semana")} className="block w-full rounded px-2.5 py-1.5 text-left text-xs hover:bg-muted">En 7 días</button>
                      {activeConvo.status === "snoozed" && (
                        <button onClick={() => setStatus(activeConvo, "open")} className="block w-full rounded px-2.5 py-1.5 text-left text-xs font-medium text-brand hover:bg-muted">Reactivar ahora</button>
                      )}
                    </div>
                  )}
                </div>

                {activeConvo.status === "resolved" ? (
                  <button
                    onClick={() => setStatus(activeConvo, "open")}
                    className="flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />Reabrir
                  </button>
                ) : (
                  <button
                    onClick={() => setStatus(activeConvo, "resolved")}
                    className="flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />Resolver
                  </button>
                )}

                <button
                  onClick={() => patchConvo(activeConvo.id, (c) => ({ ...c, aiEnabled: !c.aiEnabled }))}
                  className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${activeConvo.aiEnabled ? "bg-brand-tint text-brand" : "border text-muted-foreground"}`}
                >
                  <Bot className="h-3.5 w-3.5" />IA {activeConvo.aiEnabled ? "ON" : "OFF"}
                </button>

                <button
                  onClick={() => setShowDetails(!showDetails)}
                  className="rounded border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  title="Mostrar/ocultar detalles"
                >
                  <PanelRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Hilo de mensajes */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {activeConvo.messages.length === 0 && (
                <div className="py-12 text-center text-xs text-muted-foreground">
                  No hay mensajes en esta conversación todavía.
                </div>
              )}
              {activeConvo.messages.map((msg) => {
                if (msg.isInternal) {
                  return (
                    <div key={msg.id} className="flex justify-center">
                      <div className="max-w-[85%] rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100">
                        <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                          <Lock className="h-3 w-3" />Nota interna (solo equipo) · {msg.author || "Equipo"} · {msg.timestamp}
                        </div>
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                      </div>
                    </div>
                  );
                }
                return (
                  <div key={msg.id} className={`flex ${msg.direction === "out" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[72%] rounded-lg px-3.5 py-2 text-sm ${msg.direction === "out" ? "bg-brand text-white" : "border bg-card"}`}>
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="mt-1.5 space-y-1">
                          {msg.attachments.map((a) => (
                            <div key={a.id} className={`flex items-center gap-1.5 rounded px-2 py-1 text-xs ${msg.direction === "out" ? "bg-white/20" : "bg-muted"}`}>
                              <FileText className="h-3 w-3" />
                              <span className="truncate">{a.name}</span>
                              <span className="text-[10px] opacity-70">{a.size}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className={`mt-1 flex items-center gap-1 text-[10px] ${msg.direction === "out" ? "text-white/75" : "text-muted-foreground"}`}>
                        <span>{msg.timestamp}</span>
                        {msg.aiGenerated && <Bot className="h-3 w-3" />}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* Panel IA Copiloto */}
            {showCopilot && (
              <div className="border-t bg-muted/40 px-4 py-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold flex items-center gap-1.5 text-brand">
                    <Bot className="h-3.5 w-3.5" />Copiloto IA (con Centro de Ayuda)
                  </span>
                  <button onClick={() => setShowCopilot(false)} className="rounded p-0.5 hover:bg-muted">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {copilotLoading ? (
                  <p className="text-xs text-muted-foreground">Generando con IA...</p>
                ) : (
                  <>
                    {copilotError && <p className="text-[11px] text-amber-700 dark:text-amber-300">{copilotError}</p>}
                    {copilotOutput && (
                      <div className="rounded border bg-card p-2.5 text-xs whitespace-pre-wrap">{copilotOutput}</div>
                    )}
                    {copilotOutput && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            setReplyMode("reply");
                            setNewMsg(copilotOutput);
                            setShowCopilot(false);
                          }}
                          className="rounded bg-brand px-2.5 py-1 text-[11px] font-medium text-white hover:bg-brand-hover"
                        >
                          Usar como respuesta
                        </button>
                        <button
                          onClick={() => {
                            sendMessage(copilotOutput, true);
                            setShowCopilot(false);
                          }}
                          className="rounded border px-2.5 py-1 text-[11px] hover:bg-muted"
                        >
                          Guardar como nota interna
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Barra de herramientas del compositor (Respuesta vs Nota interna + Macros + IA) */}
            <div className="border-t bg-card pl-3 pr-3 pb-20 sm:pr-20 lg:pb-3 pt-2 space-y-2 relative">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setReplyMode("reply")}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium ${replyMode === "reply" ? "bg-brand text-white" : "text-muted-foreground hover:bg-muted"}`}
                  >
                    Responder al cliente
                  </button>
                  <button
                    onClick={() => setReplyMode("internal")}
                    className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${replyMode === "internal" ? "bg-amber-500 text-white" : "text-muted-foreground hover:bg-muted"}`}
                  >
                    <Lock className="h-3 w-3" />Nota interna
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setShowMacros(!showMacros)}
                    className="flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium hover:bg-muted"
                  >
                    <Zap className="h-3 w-3 text-brand" />Macros
                  </button>
                  <button
                    onClick={() => void runCopilot("summary")}
                    className="rounded border px-2 py-1 text-[11px] hover:bg-muted"
                  >
                    Resumir IA
                  </button>
                  <button
                    onClick={() => void runCopilot("draft")}
                    className="rounded border px-2 py-1 text-[11px] hover:bg-muted"
                  >
                    Sugerir resp.
                  </button>
                </div>
              </div>

              {/* Selector de Macros */}
              {(showMacros || newMsg.startsWith("/")) && (
                <div className="absolute bottom-24 left-3 right-3 z-30 max-h-56 overflow-y-auto rounded-lg border bg-card p-2 shadow-lg">
                  <div className="mb-1 flex items-center justify-between px-2">
                    <span className="text-[11px] font-semibold text-muted-foreground">Macros de 1 clic</span>
                    <div className="flex items-center gap-2">
                      <Link href="/preview/settings/quick-replies" className="text-[11px] text-brand hover:underline">Administrar</Link>
                      <button onClick={() => setShowMacros(false)} className="text-muted-foreground hover:text-foreground">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {matchingMacros.length === 0 ? (
                    <p className="px-2 py-3 text-xs text-muted-foreground">Sin macros que coincidan.</p>
                  ) : (
                    matchingMacros.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => applyMacro(m)}
                        className="block w-full rounded px-2.5 py-2 text-left hover:bg-muted"
                      >
                        <div className="flex items-center gap-2">
                          <code className="text-xs font-mono text-brand">{m.shortcut}</code>
                          <span className="text-xs font-medium">{m.title}</span>
                          {m.actions?.setStatus && (
                            <span className="ml-auto rounded bg-muted px-1.5 py-0.5 text-[10px]">
                              Estado: {STATUS_META[m.actions.setStatus].label}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-muted-foreground">{m.body}</p>
                      </button>
                    ))
                  )}
                </div>
              )}

              {/* Attachments preview */}
              {attachments.length > 0 && replyMode === "reply" && (
                <div className="flex flex-wrap gap-1.5">
                  {attachments.map((a) => (
                    <div key={a.id} className="flex items-center gap-1 rounded border bg-muted px-2 py-0.5 text-xs">
                      <FileText className="h-3 w-3" />
                      <span className="truncate max-w-[120px]">{a.name}</span>
                      <button onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== a.id))} className="hover:text-red-500">
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                {replyMode === "reply" && (
                  <>
                    <input type="file" ref={fileInputRef} onChange={handleFileSelect} multiple className="hidden" />
                    <button onClick={() => fileInputRef.current?.click()} className="rounded p-2 text-muted-foreground hover:bg-muted" title="Adjuntar archivo">
                      <Paperclip className="h-4 w-4" />
                    </button>
                  </>
                )}
                <input
                  value={newMsg}
                  onChange={(e) => setNewMsg(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder={
                    replyMode === "internal"
                      ? "Escribe una nota interna (solo visible para tu equipo)..."
                      : "Escribe un mensaje o / para usar una Macro..."
                  }
                  className={`flex-1 rounded-md border px-3.5 py-2 text-sm focus:outline-none focus:ring-1 ${
                    replyMode === "internal"
                      ? "border-amber-300 bg-amber-50/70 focus:border-amber-500 focus:ring-amber-400 dark:bg-amber-950/30"
                      : "bg-background focus:border-brand focus:ring-brand"
                  }`}
                />
                <button
                  onClick={() => sendMessage()}
                  disabled={!newMsg.trim() && attachments.length === 0}
                  className={`rounded-md px-3.5 py-2 text-sm font-medium text-white disabled:opacity-50 ${
                    replyMode === "internal" ? "bg-amber-500 hover:bg-amber-600" : "bg-brand hover:bg-brand-hover"
                  }`}
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="hidden lg:flex flex-1 items-center justify-center">
            <div className="text-center">
              <MessageSquare className="mx-auto h-12 w-12 text-muted-foreground/30" />
              <p className="mt-3 text-sm text-muted-foreground">Selecciona una conversación para gestionarla</p>
            </div>
          </div>
        )}

        {/* Panel derecho de detalles (modal deslizable en móvil/tablet, lateral en escritorio) */}
        {activeConvo && showDetails && (
          <div className="fixed inset-0 z-40 bg-black/40 xl:hidden" onClick={() => setShowDetails(false)} />
        )}
        {activeConvo && showDetails && (
          <div className="fixed inset-y-0 right-0 z-50 flex w-72 max-w-[90vw] shrink-0 flex-col overflow-y-auto border-l bg-card p-4 shadow-xl space-y-5 xl:static xl:z-auto xl:shadow-none">
            <div className="flex items-center justify-between xl:hidden">
              <h2 className="text-sm font-semibold">Detalles</h2>
              <button onClick={() => setShowDetails(false)} className="rounded p-1 hover:bg-muted" aria-label="Cerrar detalles">
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* Asignación */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Asignación</h3>
              <div>
                <label className="text-[11px] text-muted-foreground">Agente</label>
                <select
                  value={activeConvo.assignee || ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    patchConvo(activeConvo.id, (c) => ({ ...c, assignee: val }));
                    appendAuditLog({ type: "support", user: "Demo User", action: "Agente asignado", detail: `${activeConvo.contactName} -> ${val || "Sin asignar"}`, target: "Bandeja", status: "info" });
                  }}
                  className="mt-0.5 w-full rounded border bg-background px-2 py-1.5 text-xs"
                >
                  <option value="">Sin asignar</option>
                  {SUPPORT_AGENTS.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground">Equipo</label>
                <select
                  value={activeConvo.team || ""}
                  onChange={(e) => patchConvo(activeConvo.id, (c) => ({ ...c, team: e.target.value }))}
                  className="mt-0.5 w-full rounded border bg-background px-2 py-1.5 text-xs"
                >
                  <option value="">Sin equipo</option>
                  {SUPPORT_TEAMS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

            {/* Etiquetas compartidas */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                  <Tag className="h-3 w-3" />Etiquetas
                </h3>
                <Link href="/preview/labels" className="text-[10px] text-brand hover:underline">Editar</Link>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {crmTags.map((tag) => {
                  const activeTag = (activeConvo.tags || []).includes(tag.name);
                  return (
                    <button
                      key={tag.id}
                      onClick={() => toggleTagOnConvo(activeConvo, tag.name)}
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${activeTag ? "text-white border-transparent" : "bg-background hover:bg-muted"}`}
                      style={activeTag ? { backgroundColor: tag.color } : undefined}
                    >
                      {tag.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Encuesta CSAT */}
            {csatEnabled && (
              <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
                <h3 className="text-xs font-semibold flex items-center gap-1">
                  <Star className="h-3.5 w-3.5 text-amber-500" />Encuesta CSAT
                </h3>
                {activeConvo.csat ? (
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold text-amber-600">
                      {"★".repeat(activeConvo.csat.rating)}{"☆".repeat(5 - activeConvo.csat.rating)} ({activeConvo.csat.rating}/5)
                    </p>
                    {activeConvo.csat.comment && <p className="text-muted-foreground">&quot;{activeConvo.csat.comment}&quot;</p>}
                  </div>
                ) : activeConvo.status === "resolved" ? (
                  <div className="space-y-2">
                    <p className="text-[11px] text-muted-foreground">{csatQuestion}</p>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          onClick={() => setCsatDraftRating(n)}
                          className={`flex h-7 w-7 items-center justify-center rounded border text-xs font-semibold ${csatDraftRating >= n ? "bg-amber-400 border-amber-500 text-slate-900" : "bg-background"}`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    <input
                      value={csatDraftComment}
                      onChange={(e) => setCsatDraftComment(e.target.value)}
                      placeholder="Comentario opcional del cliente..."
                      className="w-full rounded border bg-background px-2 py-1 text-[11px]"
                    />
                    <button onClick={() => submitCsat(activeConvo)} className="w-full rounded bg-brand py-1 text-xs font-medium text-white hover:bg-brand-hover">
                      Registrar respuesta CSAT
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Se habilita al marcar la conversación como <strong>Resuelta</strong>.
                  </p>
                )}
              </div>
            )}

            {/* Atributos personalizados */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Atributos</h3>
              <div className="space-y-1">
                {Object.entries(activeConvo.customAttributes || {}).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-2 rounded bg-muted/50 px-2 py-1 text-[11px]">
                    <span className="truncate"><strong>{k}:</strong> {v}</span>
                    <button onClick={() => removeCustomAttr(activeConvo, k)} className="text-muted-foreground hover:text-red-500">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1">
                <input value={newAttr.key} onChange={(e) => setNewAttr({ ...newAttr, key: e.target.value })} placeholder="Campo" className="rounded border bg-background px-2 py-1 text-[11px]" />
                <input value={newAttr.value} onChange={(e) => setNewAttr({ ...newAttr, value: e.target.value })} placeholder="Valor" className="rounded border bg-background px-2 py-1 text-[11px]" />
              </div>
              <button onClick={() => addCustomAttr(activeConvo)} className="w-full rounded border py-1 text-[11px] hover:bg-muted">
                Añadir atributo
              </button>
            </div>

            {/* Recordatorios */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                <Bell className="h-3 w-3" />Recordatorios
              </h3>
              {activeConvo.reminders.map((r) => (
                <label key={r.id} className="flex items-start gap-2 text-xs">
                  <input type="checkbox" checked={r.done} onChange={() => toggleConvoReminder(activeConvo.id, r.id)} className="mt-0.5" />
                  <span className={r.done ? "line-through text-muted-foreground" : ""}>
                    {r.text} {r.date !== "Sin fecha" ? `(${r.date})` : ""}
                  </span>
                </label>
              ))}
              <input value={newReminder.text} onChange={(e) => setNewReminder({ ...newReminder, text: e.target.value })} placeholder="Nuevo recordatorio..." className="w-full rounded border bg-background px-2 py-1 text-[11px]" />
              <div className="flex gap-1">
                <input type="date" value={newReminder.date} onChange={(e) => setNewReminder({ ...newReminder, date: e.target.value })} className="flex-1 rounded border bg-background px-1.5 py-1 text-[11px]" />
                <button onClick={() => addConvoReminder(activeConvo.id)} className="rounded bg-brand px-2.5 py-1 text-[11px] text-white">OK</button>
              </div>
            </div>
          </div>
        )}

        {/* Calendario incrustado */}
        {showCalendar && (
          <InboxCalendarPanel contactName={activeConvo?.contactName} onClose={() => setShowCalendar(false)} />
        )}
      </div>

      {/* Modal de canales */}
      {showConnect && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setShowConnect(false)}>
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-lg border bg-card p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-tint">
                  <Link2 className="h-5 w-5 text-brand" />
                </div>
                <div>
                  <h3 className="font-semibold">Canales de comunicación</h3>
                  <p className="text-xs text-muted-foreground">Conecta y administra tus canales de entrada</p>
                </div>
              </div>
              <button onClick={() => setShowConnect(false)} className="rounded p-1 hover:bg-muted"><X className="h-5 w-5" /></button>
            </div>

            <div className="space-y-3">
              {channels.map((ch) => {
                const Icon = CHANNEL_ICONS[ch.type] || MessageSquare;
                const color = CHANNEL_COLORS[ch.type] || "";
                return (
                  <div key={ch.id} className="rounded-lg border p-3.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${color}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-medium">{ch.label}</p>
                        {ch.connected && ch.account && <p className="text-xs text-muted-foreground">{ch.account}</p>}
                      </div>
                    </div>
                    {ch.connected ? (
                      <button onClick={() => toggleChannel(ch.id, "")} className="rounded border border-red-200 px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-50">
                        Desconectar
                      </button>
                    ) : connectingChannel === ch.id ? (
                      <div className="flex items-center gap-1.5">
                        <input value={connectInput} onChange={(e) => setConnectInput(e.target.value)} placeholder="Cuenta o token" className="w-32 rounded border bg-background px-2 py-1 text-xs" />
                        <button onClick={() => { toggleChannel(ch.id, connectInput.trim() || "Conectado"); setConnectInput(""); setConnectingChannel(null); }} className="rounded bg-brand px-2.5 py-1 text-xs text-white">OK</button>
                      </div>
                    ) : (
                      <button onClick={() => setConnectingChannel(ch.id)} className="rounded bg-brand px-3 py-1 text-xs font-medium text-white hover:bg-brand-hover">
                        Conectar
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t flex flex-wrap gap-4">
              <Link href="/preview/settings/ai-providers" className="flex items-center gap-1 text-xs text-brand hover:underline">
                <Settings className="h-3 w-3" />Configurar IA
              </Link>
              <Link href="/preview/support-settings" className="flex items-center gap-1 text-xs text-brand hover:underline">
                <Globe className="h-3 w-3" />Configurar Widget Web y SLA
              </Link>
              <Link href="/preview/settings/integrations" className="flex items-center gap-1 text-xs text-brand hover:underline">
                <Bot className="h-3 w-3" />Conectar Lety.ai
              </Link>
              <Link href="/preview/settings/whatsapp" className="flex items-center gap-1 text-xs text-brand hover:underline">
                <Phone className="h-3 w-3" />WhatsApp Cloud API real
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
