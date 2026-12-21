/**
 * Cliente (navegador) de Composio: guarda la API key, y sincroniza Gmail → Bandeja
 * y Google Calendar → Calendario + recordatorios de reuniones.
 */
import { loadFromStorage, saveToStorage } from "@/lib/local-storage";
import { loadReminders, saveReminders, toLocalDateTime, type Reminder } from "@/lib/reminders";
import { normalizeConversation, type SupportConversation, type SupportMessage } from "@/lib/support-store";
import type { GmailMessage, GoogleEvent } from "@/lib/composio-google";

type IntegrationConfig = { id: string; platform: string; apiKey: string; connected: boolean; connectedAt: string };

export const INTEGRATIONS_KEY = "crm_integrations";
export const GOOGLE_EVENTS_KEY = "google_calendar_events";
export const COMPOSIO_SYNC_META_KEY = "composio_sync_meta";
export const MEETING_LEAD_KEY = "composio_meeting_lead_min";
const GCAL_PREFIX = "gcal_";

// ───────────── Clave guardada (misma convención que el resto de integraciones) ─────────────

export function getSavedComposioKey(): string {
  const list = loadFromStorage<IntegrationConfig[]>(INTEGRATIONS_KEY, []);
  return list.find((i) => i.platform === "composio")?.apiKey?.trim() || "";
}

export function saveComposioKey(apiKey: string): void {
  const list = loadFromStorage<IntegrationConfig[]>(INTEGRATIONS_KEY, []);
  const now = new Date().toISOString();
  const idx = list.findIndex((i) => i.platform === "composio");
  const entry: IntegrationConfig = {
    id: idx >= 0 ? list[idx]!.id : "int1",
    platform: "composio",
    apiKey,
    connected: Boolean(apiKey),
    connectedAt: apiKey ? now : "",
  };
  saveToStorage(INTEGRATIONS_KEY, idx >= 0 ? list.map((i, n) => (n === idx ? entry : i)) : [...list, entry]);
  // Una clave nueva anula errores previos (p. ej. "falta la clave") para que sincronice de inmediato
  saveToStorage(COMPOSIO_SYNC_META_KEY, {
    ...loadFromStorage<Record<string, unknown>>(COMPOSIO_SYNC_META_KEY, {}),
    gmailError: "",
    calendarError: "",
    gmailFailAt: "",
    calendarFailAt: "",
  });
}

export function composioHeaders(): Record<string, string> {
  const key = getSavedComposioKey();
  return key ? { "x-composio-key": key } : {};
}

export async function composioPost<T = Record<string, unknown>>(
  url: string,
  body: Record<string, unknown>
): Promise<T & { ok: boolean; error?: string; needsKey?: boolean; transient?: boolean }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...composioHeaders() },
      body: JSON.stringify(body),
    });
    try {
      return (await res.json()) as T & { ok: boolean; error?: string; needsKey?: boolean };
    } catch {
      // Vercel devuelve HTML (timeout/502) en vez de JSON
      return { ok: false, error: `El servidor tardó demasiado o falló (HTTP ${res.status}).` } as T & { ok: boolean; error?: string };
    }
  } catch {
    // Red caída o navegación en curso: no es un fallo real, no debe frenar los reintentos
    return { ok: false, transient: true, error: "Sin conexión con el servidor." } as T & { ok: boolean; error?: string; transient?: boolean };
  }
}

// ───────────── Estado de la sincronización ─────────────

type SyncMeta = {
  gmailAt?: string;
  calendarAt?: string;
  gmailError?: string;
  calendarError?: string;
  gmailFailAt?: string;
  calendarFailAt?: string;
  gmailEmail?: string;
};

export function loadSyncMeta(): SyncMeta {
  return loadFromStorage<SyncMeta>(COMPOSIO_SYNC_META_KEY, {});
}

function patchSyncMeta(patch: Partial<SyncMeta>) {
  saveToStorage(COMPOSIO_SYNC_META_KEY, { ...loadSyncMeta(), ...patch });
}

// ───────────── Gmail → Bandeja unificada ─────────────

function shortStamp(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? d.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("es", { day: "2-digit", month: "short" });
}

/** Convierte mensajes de Gmail en conversaciones del canal Correo, sin pisar lo ya gestionado. */
export function mergeGmailIntoConversations(
  existing: SupportConversation[],
  messages: GmailMessage[]
): { conversations: SupportConversation[]; added: number } {
  const byThread = new Map<string, GmailMessage[]>();
  for (const m of messages) byThread.set(m.threadId, [...(byThread.get(m.threadId) || []), m]);

  const result = [...existing];
  let added = 0;
  for (const [threadId, msgs] of byThread) {
    const convoId = `gmail_${threadId}`;
    const sorted = [...msgs].sort((a, b) => a.date.localeCompare(b.date));
    const toSupport = (m: GmailMessage): SupportMessage => ({
      id: `gm_${m.id}`,
      direction: m.labels.includes("SENT") ? "out" : "in",
      text: `${m.subject}\n\n${m.text}`.replace(/\n{3,}/g, "\n\n").trim(),
      timestamp: shortStamp(m.date),
      createdAt: m.date,
      channel: "email",
    });
    const idx = result.findIndex((c) => c.id === convoId);
    if (idx === -1) {
      const last = sorted[sorted.length - 1]!;
      added += sorted.length;
      result.unshift(
        normalizeConversation({
          id: convoId,
          contactName: last.fromName || last.fromEmail || "Correo",
          phone: last.fromEmail,
          channel: "email",
          lastMessage: last.subject,
          unread: sorted.filter((m) => m.unread && !m.labels.includes("SENT")).length,
          messages: sorted.map(toSupport),
          aiEnabled: false,
          reminders: [],
          createdAt: sorted[0]!.date,
          customAttributes: { origen: "Gmail (Composio)", asunto: last.subject },
        })
      );
      continue;
    }
    const convo = result[idx]!;
    const known = new Set(convo.messages.map((m) => m.id));
    const fresh = sorted.filter((m) => !known.has(`gm_${m.id}`));
    if (fresh.length === 0) continue;
    added += fresh.length;
    const all = [...convo.messages, ...fresh.map(toSupport)].sort((a, b) =>
      (a.createdAt || "").localeCompare(b.createdAt || "")
    );
    result[idx] = {
      ...convo,
      messages: all,
      lastMessage: fresh[fresh.length - 1]!.subject,
      unread: convo.unread + fresh.filter((m) => m.unread && !m.labels.includes("SENT")).length,
      status: convo.status === "resolved" ? "open" : convo.status,
    };
  }
  // Las conversaciones con actividad más reciente primero
  result.sort((a, b) => {
    const la = a.messages[a.messages.length - 1]?.createdAt || a.createdAt || "";
    const lb = b.messages[b.messages.length - 1]?.createdAt || b.createdAt || "";
    return lb.localeCompare(la);
  });
  return { conversations: result, added };
}

const GMAIL_MAX_MESSAGES = 20; // por cuenta de Gmail
const GMAIL_MAX_PAGES = 4;

type SyncPostResult = {
  ok: boolean;
  error?: string;
  needsKey?: boolean;
  transient?: boolean;
  messages?: GmailMessage[];
  nextPageToken?: string;
  size?: number;
  accounts?: Array<{ id: string; email?: string }>;
};

/** "Multiple gmail accounts connected … - "gmail_a" - "gmail_b"" → ids (red de seguridad si no se pudo listar). */
function accountsFromError(message?: string): string[] {
  if (!message || !/multiple .*accounts? connected/i.test(message)) return [];
  return [...message.matchAll(/-\s*"([^"]+)"/g)].map((m) => m[1] as string);
}

/**
 * Trae el correo página por página y lo va guardando en la Bandeja a medida que llega.
 * Si hay varias cuentas de Gmail conectadas en Composio, sincroniza todas (Composio exige indicar la cuenta).
 */
export async function syncGmailToInbox(): Promise<{ ok: boolean; added: number; error?: string; needsKey?: boolean }> {
  let added = 0;
  let email = "";
  let anyOk = false;
  let firstFail: SyncPostResult | null = null;

  const listed = await composioPost<{ accounts?: Array<{ id: string; email?: string }> }>("/api/composio/sync", { action: "gmail_accounts" });
  if (!listed.ok && (listed as SyncPostResult).needsKey) return { ok: false, added: 0, error: listed.error, needsKey: true };
  let accounts: Array<string | undefined> = (listed.ok ? listed.accounts || [] : []).length > 1
    ? (listed.accounts || []).map((a) => a.id)
    : [undefined];

  for (let ai = 0; ai < accounts.length; ai++) {
    const account = accounts[ai];
    let pageToken: string | undefined;
    let size = 10;
    let fetched = 0;
    for (let page = 0; page < GMAIL_MAX_PAGES && fetched < GMAIL_MAX_MESSAGES; page++) {
      const data = (await composioPost<{ messages?: GmailMessage[]; nextPageToken?: string; size?: number }>(
        "/api/composio/sync",
        { action: "gmail_inbox", size, ...(account ? { account } : {}), ...(pageToken ? { pageToken } : {}) }
      )) as SyncPostResult;
      if (!data.ok) {
        const ids = account ? [] : accountsFromError(data.error);
        if (ids.length > 1 && fetched === 0) {
          accounts = ids; // la lista no llegó pero el error trae las cuentas: reintenta con todas
          ai = -1;
          break;
        }
        if (fetched === 0 && !firstFail) firstFail = data;
        break; // lo que ya llegó se conserva; el resto se reintenta en la próxima vuelta
      }
      anyOk = true;
      const messages = data.messages || [];
      fetched += messages.length;
      size = data.size || size;
      email = email || messages[0]?.to?.match(/[\w.+-]+@[\w.-]+/)?.[0] || "";
      const existing = loadFromStorage<SupportConversation[]>("inbox_conversations", []);
      const merged = mergeGmailIntoConversations(existing, messages);
      if (merged.added > 0) {
        saveToStorage("inbox_conversations", merged.conversations);
        added += merged.added;
      }
      pageToken = data.nextPageToken;
      if (!pageToken) break;
    }
  }

  if (!anyOk && firstFail) {
    if (!firstFail.transient) patchSyncMeta({ gmailError: firstFail.error || "Error", gmailFailAt: new Date().toISOString() });
    return { ok: false, added: 0, error: firstFail.error, needsKey: firstFail.needsKey };
  }

  email = email || loadSyncMeta().gmailEmail || "Gmail";
  // Marca el canal Correo como conectado
  const channels = loadFromStorage<Array<{ id: string; type: string; label: string; connected: boolean; account: string }>>("inbox_channels", []);
  if (channels.length > 0) {
    const has = channels.some((c) => c.type === "email");
    const next = has
      ? channels.map((c) => (c.type === "email" ? { ...c, connected: true, account: email, label: "Correo (Gmail vía Composio)" } : c))
      : [...channels, { id: "ch4", type: "email", label: "Correo (Gmail vía Composio)", connected: true, account: email }];
    if (JSON.stringify(next) !== JSON.stringify(channels)) saveToStorage("inbox_channels", next);
  }
  patchSyncMeta({ gmailAt: new Date().toISOString(), gmailError: "", gmailFailAt: "", gmailEmail: email });
  return { ok: true, added };
}

// ───────────── Google Calendar → Calendario + recordatorios ─────────────

export type GoogleEventCache = GoogleEvent[];

export function loadGoogleEvents(): GoogleEvent[] {
  return loadFromStorage<GoogleEvent[]>(GOOGLE_EVENTS_KEY, []);
}

export function getMeetingLeadMinutes(): number {
  const n = Number(loadFromStorage<number>(MEETING_LEAD_KEY, 10));
  return Number.isFinite(n) && n >= 0 && n <= 120 ? n : 10;
}

/** Recordatorios (con popup y sonido) a partir de las reuniones con hora de Google. */
export function buildMeetingReminders(
  events: GoogleEvent[],
  existing: Reminder[],
  leadMin: number,
  now: Date = new Date()
): { reminders: Reminder[]; changed: boolean } {
  const wanted = new Map<string, Reminder>();
  for (const e of events) {
    if (e.allDay) continue;
    const start = new Date(e.start);
    if (Number.isNaN(start.getTime())) continue;
    // Reuniones que ya empezaron hace más de 30 min no generan aviso
    if (start.getTime() < now.getTime() - 30 * 60_000) continue;
    const when = toLocalDateTime(new Date(start.getTime() - leadMin * 60_000));
    const hhmm = start.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
    const parts = [`${start.toLocaleDateString("es", { weekday: "short", day: "numeric", month: "short" })} a las ${hhmm}`];
    if (e.meetLink) parts.push(`Enlace: ${e.meetLink}`);
    if (e.location) parts.push(`Lugar: ${e.location}`);
    if (e.attendees.length) parts.push(`Con: ${e.attendees.slice(0, 4).join(", ")}`);
    wanted.set(`${GCAL_PREFIX}${e.id}`, {
      id: `${GCAL_PREFIX}${e.id}`,
      title: `📅 ${e.title}`,
      description: parts.join(" · "),
      dateTime: when,
      repeat: "none",
      sound: true,
      popup: true,
      active: true,
      dismissed: false,
      createdAt: now.toISOString(),
    });
  }

  let changed = false;
  const next: Reminder[] = [];
  for (const r of existing) {
    if (!r.id.startsWith(GCAL_PREFIX)) {
      next.push(r);
      continue;
    }
    const w = wanted.get(r.id);
    if (!w) {
      // Reunión cancelada/movida fuera de la ventana: se elimina el aviso pendiente
      if (!r.dismissed) changed = true;
      else next.push(r);
      continue;
    }
    wanted.delete(r.id);
    if (r.dateTime !== w.dateTime || r.title !== w.title || r.description !== w.description) {
      // La hora cambió: vuelve a avisar
      next.push({ ...r, ...w, createdAt: r.createdAt, dismissed: r.dateTime === w.dateTime ? r.dismissed : false });
      changed = true;
    } else {
      next.push(r);
    }
  }
  for (const w of wanted.values()) {
    next.push(w);
    changed = true;
  }
  return { reminders: next, changed };
}

export async function syncCalendar(): Promise<{ ok: boolean; count: number; error?: string; needsKey?: boolean }> {
  const data = await composioPost<{ events?: GoogleEvent[] }>("/api/composio/sync", { action: "calendar_events", daysAhead: 14 });
  if (!data.ok) {
    if (!data.transient) patchSyncMeta({ calendarError: data.error || "Error", calendarFailAt: new Date().toISOString() });
    return { ok: false, count: 0, error: data.error, needsKey: data.needsKey };
  }
  const events = data.events || [];
  saveToStorage(GOOGLE_EVENTS_KEY, events);
  const { reminders, changed } = buildMeetingReminders(events, loadReminders<Reminder[]>([]), getMeetingLeadMinutes());
  if (changed) saveReminders(reminders);
  patchSyncMeta({ calendarAt: new Date().toISOString(), calendarError: "", calendarFailAt: "" });
  return { ok: true, count: events.length };
}

/** Una vuelta completa (Calendar + Gmail) respetando un intervalo mínimo por servicio. */
export async function runComposioSync(opts: { force?: boolean; minIntervalMs?: number } = {}): Promise<void> {
  const min = opts.minIntervalMs ?? 4 * 60_000;
  const meta = loadSyncMeta();
  const due = (okAt?: string, failAt?: string) => {
    if (opts.force) return true;
    if (failAt && Date.now() - new Date(failAt).getTime() < 15 * 60_000) return false; // no insistir tras un error
    return !okAt || Date.now() - new Date(okAt).getTime() >= min;
  };
  const tasks: Promise<unknown>[] = [];
  if (due(meta.calendarAt, meta.calendarFailAt)) tasks.push(syncCalendar());
  if (due(meta.gmailAt, meta.gmailFailAt)) tasks.push(syncGmailToInbox());
  await Promise.allSettled(tasks);
}

