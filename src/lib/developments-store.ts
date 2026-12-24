import { generateId, loadValidatedFromStorage, saveToStorage } from "@/lib/local-storage";
import { z } from "zod";

export type DevelopmentScale = "focus" | "queue" | "parking" | "done";
export type DevelopmentKind = "internal" | "commercial" | "both";

export interface DevelopmentAction {
  id: string;
  title: string;
  done: boolean;
  doneAt?: string;
  dueDate?: string; // YYYY-MM-DD: fecha máxima para terminar este paso
}

export interface DevelopmentCompetitor {
  id: string;
  name: string;
  url: string;
  notes: string; // qué hacen, precio, en qué soy distinto
}

export interface DevelopmentReminder {
  id: string;
  date: string; // YYYY-MM-DD or ISO datetime-local
  note: string;
  done: boolean;
}

export interface DevelopmentDailyLog {
  id: string;
  date: string; // YYYY-MM-DD
  hours: number;
  status: "completed" | "in_progress" | "unfinished";
  note: string;
}

/** Minutes logged in the current local Monday–Sunday week for one development. */
export function getWeeklyWorkMinutes(logs: DevelopmentDailyLog[] = [], now = new Date()): number {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysSinceMonday = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - daysSinceMonday);
  const nextMonday = new Date(monday);
  nextMonday.setDate(monday.getDate() + 7);
  const key = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const start = key(monday);
  const end = key(nextMonday);
  return logs.reduce((total, log) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(log.date) || log.date < start || log.date >= end) return total;
    const minutes = Number(log.hours) * 60;
    return total + (Number.isFinite(minutes) && minutes > 0 ? minutes : 0);
  }, 0);
}

export interface DevelopmentDoc {
  id: string;
  name: string;
  content: string;
  uploadedAt: string;
}

export interface DevelopmentExtraLink {
  id: string;
  label: string;
  url: string;
}

export interface DevelopmentItem {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  webUrl: string;
  githubUrl: string;
  tools: string[];
  toolsToImplement?: string[]; // herramientas que quiero implementar
  extraLinks?: DevelopmentExtraLink[]; // enlaces adicionales
  notes?: string; // notas libres del proyecto
  docs?: DevelopmentDoc[]; // documentos .md subidos
  wishlist?: DevelopmentAction[]; // checklist de ideas / cosas que le quiero hacer
  competitors?: DevelopmentCompetitor[]; // competencia identificada
  startDate?: string; // YYYY-MM-DD inicio del desarrollo (por defecto: fecha de creación)
  deadline?: string; // YYYY-MM-DD fecha máxima para terminar
  maddAssigned?: boolean;
  maddTemplate?: "express" | "pro";
  scale: DevelopmentScale;
  kind: DevelopmentKind;
  showOnDashboard: boolean;
  whereILeftOff: string;
  actions: DevelopmentAction[];
  reminders: DevelopmentReminder[];
  dailyLogs?: DevelopmentDailyLog[];
  /** Retains project-only fields when this record is moved between modules. */
  projectSnapshot?: Record<string, unknown>;
  manualProgress?: number; // % de desarrollo manual cuando no hay checklist
  potentialScore: number; // 1..5 comercial
  internalScore: number; // 1..5 utilidad interna
  easeScore: number; // 1..5 facilidad de terminar
  focusMinutesSpent?: number; // minutos acumulados con el temporizador anti-procrastinacion
  analystReport?: string; // resumen guardado del Analista Tecnico & Mercado
  analystUpdatedAt?: string;
  mood?: string; // emocion / energia actual con este proyecto
  lastTouchedAt: string;
  createdAt: string;
  updatedAt: string;
}

export const DEVELOPMENTS_STORAGE_KEY = "developments_v1";

/** Accepts bare domains and stores a safe absolute HTTP(S) URL. */
export function normalizePublicUrl(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export const SCALE_META: Record<
  DevelopmentScale,
  { label: string; shortLabel: string; max?: number; color: string; bg: string; desc: string }
> = {
  focus: {
    label: "1ª escala · Foco principal",
    shortLabel: "Foco",
    max: 3,
    color: "text-orange-700",
    bg: "bg-orange-100 text-orange-800 border border-orange-200/70",
    desc: "Lo que estás trabajando ahora mismo. Recomendado: máximo 3.",
  },
  queue: {
    label: "2ª escala · En cola",
    shortLabel: "En cola",
    max: 5,
    color: "text-sky-700",
    bg: "bg-sky-100 text-sky-800 border border-sky-200/70",
    desc: "Proyectos valiosos esperando su turno apenas cierres uno de foco.",
  },
  parking: {
    label: "3ª escala · Estacionamiento",
    shortLabel: "Estacionamiento",
    color: "text-slate-600",
    bg: "bg-slate-100 text-slate-600 border border-slate-200/70",
    desc: "Ideas futuras o pausadas para que no se olviden ni te distraigan hoy.",
  },
  done: {
    label: "Terminados",
    shortLabel: "Terminados",
    color: "text-emerald-700",
    bg: "bg-emerald-100 text-emerald-800 border border-emerald-200/70",
    desc: "Lo que ya cerraste y entregaste. ¡Celebra cada avance!",
  },
};

export const KIND_META: Record<
  DevelopmentKind,
  { label: string; badge: string }
> = {
  internal: { label: "Interna", badge: "bg-slate-100 text-slate-700 border-slate-200" },
  commercial: { label: "Comercializable", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  both: { label: "Interna + Vender", badge: "bg-indigo-50 text-indigo-700 border-indigo-200" },
};

export const SUGGESTED_CATEGORIES = [
  "CRM & Ventas",
  "Prospección",
  "Networking & Ferias",
  "Legal",
  "Diseño",
  "IA & Automatización",
  "Marketing & SEO",
  "Contenido & Educación",
  "Producto Digital",
  "Operaciones internas",
  "Sin categoría",
];

function nowIso(): string {
  return new Date().toISOString();
}

export function createSeedDevelopments(): DevelopmentItem[] {
  const now = nowIso();
  return [
    {
      id: "dev_localrank_crm",
      name: "LocalRank CRM",
      description: "CRM propio con prospección, pipeline, cotizador IA, tarjetas QR y escáner OCR para ferias.",
      category: "CRM & Ventas",
      tags: ["crm", "ventas", "ia", "nextjs"],
      webUrl: "https://localrankcrm-livid.vercel.app",
      githubUrl: "https://github.com/kmilo1978/localrankcrm",
      tools: ["Vercel", "Supabase", "GitHub", "Composio", "Gemini"],
      scale: "focus",
      kind: "both",
      showOnDashboard: true,
      whereILeftOff: "Tarjetas QR y escáner listos; ahora organizando el Radar de Foco y Desarrollos.",
      actions: [
        { id: "a1", title: "Dashboard con gráficas reales", done: true, doneAt: now },
        { id: "a2", title: "Tarjetas digitales + QR offline", done: true, doneAt: now },
        { id: "a3", title: "Escáner 3-en-1 con Gemini Vision", done: true, doneAt: now },
        { id: "a4", title: "Sección Desarrollos + Radar de Foco", done: true, doneAt: now },
        { id: "a5", title: "Probar flujo completo en feria desde celular", done: false },
      ],
      reminders: [],
      potentialScore: 5,
      internalScore: 5,
      easeScore: 4,
      lastTouchedAt: now,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function loadDevelopments(): DevelopmentItem[] {
  // Older project records may contain extra fields, so keep them via passthrough.
  // A malformed collection is archived by loadValidatedFromStorage before fallback.
  const storedShape = z.array(z.object({ name: z.string() }).passthrough())
    .transform((rows) => rows as unknown as DevelopmentItem[]);
  const items = loadValidatedFromStorage(DEVELOPMENTS_STORAGE_KEY, [], storedShape);
  if (!Array.isArray(items) || items.length === 0) {
    return createSeedDevelopments();
  }
  return items;
}

export function saveDevelopments(items: DevelopmentItem[]): void {
  saveToStorage(DEVELOPMENTS_STORAGE_KEY, items);
}

export function getDevelopmentProgress(
  item: Pick<DevelopmentItem, "scale" | "actions" | "manualProgress">
): number {
  if (item.scale === "done") return 100;
  if (!item.actions || item.actions.length === 0) {
    return Math.max(0, Math.min(100, Math.round(item.manualProgress ?? 0)));
  }
  const doneCount = item.actions.filter((a) => a.done).length;
  return Math.round((doneCount / item.actions.length) * 100);
}

export function getDaysSinceTouched(item: DevelopmentItem): number {
  const ts = new Date(item.lastTouchedAt || item.updatedAt || item.createdAt).getTime();
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, Math.floor((Date.now() - ts) / 86_400_000));
}

export function getFreshnessStatus(item: DevelopmentItem): {
  level: "fresh" | "cooling" | "stale";
  label: string;
  dotClass: string;
  textClass: string;
} {
  if (item.scale === "done") {
    return { level: "fresh", label: "Terminado", dotClass: "bg-emerald-300", textClass: "text-emerald-700" };
  }
  const days = getDaysSinceTouched(item);
  if (days <= 3) {
    return {
      level: "fresh",
      label: days === 0 ? "Hoy" : `Hace ${days}d`,
      dotClass: "bg-emerald-300",
      textClass: "text-emerald-700",
    };
  }
  if (days <= 7) {
    return {
      level: "cooling",
      label: `Hace ${days}d`,
      dotClass: "bg-amber-300",
      textClass: "text-amber-700",
    };
  }
  return {
    level: "stale",
    label: `Hace ${days}d`,
    dotClass: "bg-rose-300",
    textClass: "text-rose-600",
  };
}

export function getNextAction(item: DevelopmentItem): DevelopmentAction | null {
  return item.actions.find((a) => !a.done) || null;
}

export function getPriorityScore(item: DevelopmentItem): number {
  const progress = getDevelopmentProgress(item);
  const score =
    item.potentialScore * 1.4 +
    item.internalScore * 1.1 +
    item.easeScore * 1.2 +
    (progress / 100) * 3.0;
  return Math.round(score * 10) / 10;
}

export function inferCategoryLocal(item: Pick<DevelopmentItem, "name" | "description" | "tags" | "tools">): string {
  const text = `${item.name} ${item.description} ${item.tags.join(" ")} ${item.tools.join(" ")}`.toLowerCase();
  if (/(legal|abogad|derecho|demanda|accidente|reclamo|aerocompensa|croma|juridic|contrato)/.test(text)) return "Legal";
  if (/(prospecc|lead|scout|cold|linkedin|outreach|scraper|email finder|enriquec)/.test(text)) return "Prospección";
  if (/(diseñ|disen|design|cuadro|art|bliss|estilo|canva|figma|video|logo|branding)/.test(text)) return "Diseño";
  if (/(qr|nfc|tarjeta|escarapela|feria|networking|evento)/.test(text)) return "Networking & Ferias";
  if (/(crm|pipeline|cliente|lead|venta|cotiz|propuesta|cartera)/.test(text)) return "CRM & Ventas";
  if (/(seo|google|ranking|anuncio|ads|marketing|redes|instagram|tiktok|funnel)/.test(text)) return "Marketing & SEO";
  if (/(ia|ai|agente|gpt|claude|gemini|automatiz|n8n|bot|ocr|mcp)/.test(text)) return "IA & Automatización";
  if (/(curso|clase|taller|guia|ebook|youtube|video|contenido|podcast)/.test(text)) return "Contenido & Educación";
  if (/(saas|app|suscripci|tienda|ecommerce|plataforma|producto)/.test(text)) return "Producto Digital";
  if (/(finanza|factura|soporte|equipo|interno|proceso|rh|operaci)/.test(text)) return "Operaciones internas";
  return "Sin categoría";
}

// ───────── Timeline / plazo máximo ─────────

const DAY_MS = 86_400_000;

/** Convierte "YYYY-MM-DD" en milisegundos a medianoche LOCAL (evita el desfase de zona horaria). */
export function parseDay(value?: string): number | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
}

export function toDayString(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function todayDayMs(): number {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function addDaysToDay(baseMs: number, days: number): string {
  const d = new Date(baseMs);
  return toDayString(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime());
}

export type TimelineState = "none" | "done" | "late" | "risk" | "ontrack";

export interface TimelineInfo {
  state: TimelineState;
  label: string;
  startMs: number;
  endMs: number;
  totalDays: number;
  elapsedDays: number;
  daysLeft: number;
  timePct: number; // % del plazo ya consumido (0-100)
}

export const TIMELINE_STYLE: Record<
  Exclude<TimelineState, "none">,
  { badge: string; dot: string; bar: string }
> = {
  done: { badge: "border-emerald-200 bg-emerald-50 text-emerald-700", dot: "bg-emerald-400", bar: "bg-emerald-300" },
  ontrack: { badge: "border-sky-200 bg-sky-50 text-sky-700", dot: "bg-sky-400", bar: "bg-indigo-300" },
  risk: { badge: "border-amber-200 bg-amber-50 text-amber-800", dot: "bg-amber-400", bar: "bg-amber-300" },
  late: { badge: "border-rose-200 bg-rose-50 text-rose-700", dot: "bg-rose-400", bar: "bg-rose-300" },
};

export function getTimelineInfo(input: {
  startDate?: string;
  deadline?: string;
  createdAt?: string;
  progress: number;
  done: boolean;
}): TimelineInfo {
  const today = todayDayMs();
  const end = parseDay(input.deadline);
  const empty: TimelineInfo = {
    state: "none",
    label: "",
    startMs: today,
    endMs: today,
    totalDays: 0,
    elapsedDays: 0,
    daysLeft: 0,
    timePct: 0,
  };
  if (end === null) return empty;

  let start = parseDay(input.startDate);
  if (start === null) {
    const c = input.createdAt ? new Date(input.createdAt) : null;
    start = c && !Number.isNaN(c.getTime())
      ? new Date(c.getFullYear(), c.getMonth(), c.getDate()).getTime()
      : today;
  }
  if (start > end) start = end;

  const totalDays = Math.max(1, Math.round((end - start) / DAY_MS));
  const elapsedDays = Math.round((today - start) / DAY_MS);
  const daysLeft = Math.round((end - today) / DAY_MS);
  const timePct = Math.max(0, Math.min(100, (elapsedDays / totalDays) * 100));

  let state: TimelineState;
  let label: string;
  if (input.done) {
    state = "done";
    label = "Terminado";
  } else if (daysLeft < 0) {
    state = "late";
    label = `Atrasado ${-daysLeft} d`;
  } else {
    // Riesgo: ya se gastó bastante más tiempo del que se avanzó.
    state = input.progress < timePct - 25 ? "risk" : "ontrack";
    label = daysLeft === 0 ? "Vence hoy" : `Quedan ${daysLeft} d`;
  }
  return { state, label, startMs: start, endMs: end, totalDays, elapsedDays, daysLeft, timePct };
}

export function makeNewDevelopment(partial: Partial<DevelopmentItem> & { name: string }): DevelopmentItem {
  const now = nowIso();
  const base: DevelopmentItem = {
    // Conserva TODO lo que envía el formulario (notas, herramientas por implementar,
    // % manual, ánimo, checklists, competencia, fechas...). Antes se descartaban al crear.
    ...partial,
    id: `dev_${generateId()}`,
    name: partial.name.trim(),
    description: partial.description?.trim() || "",
    category: partial.category?.trim() || "Sin categoría",
    tags: partial.tags || [],
    webUrl: partial.webUrl?.trim() || "",
    githubUrl: partial.githubUrl?.trim() || "",
    tools: partial.tools || [],
    scale: partial.scale || "parking",
    kind: partial.kind || "both",
    showOnDashboard: partial.showOnDashboard ?? partial.scale === "focus",
    whereILeftOff: partial.whereILeftOff?.trim() || "",
    actions: partial.actions || [],
    reminders: partial.reminders || [],
    potentialScore: partial.potentialScore ?? 3,
    internalScore: partial.internalScore ?? 3,
    easeScore: partial.easeScore ?? 3,
    lastTouchedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  if (!partial.category || partial.category === "Sin categoría") {
    base.category = inferCategoryLocal(base);
  }
  return base;
}
