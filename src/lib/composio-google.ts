/**
 * Lectura de Gmail y Google Calendar a través de Composio.
 * Los parsers son puros (se prueban con datos de ejemplo); los fetchers llaman a Composio.
 */
import {
  executeComposioTool,
  isTransientComposioError,
  listActiveComposioAccounts,
  parseMultipleAccountsError,
  RESPONSE_TOO_LARGE,
} from "@/lib/composio";

export type GmailMessage = {
  id: string;
  threadId: string;
  fromName: string;
  fromEmail: string;
  to: string;
  subject: string;
  text: string;
  /** ISO 8601 */
  date: string;
  unread: boolean;
  labels: string[];
};

export type GoogleEvent = {
  id: string;
  title: string;
  /** ISO con hora, o "YYYY-MM-DD" si es de todo el día. */
  start: string;
  end: string;
  allDay: boolean;
  meetLink: string;
  location: string;
  htmlLink: string;
  attendees: string[];
  calendar: string;
  description: string;
};

/** Separa 'Nombre <correo@x.com>' en nombre y correo. */
export function parseSender(raw: string): { name: string; email: string } {
  const s = (raw || "").trim();
  const m = s.match(/^(.*?)<([^>]+)>\s*$/);
  if (m) {
    const name = (m[1] ?? "").trim().replace(/^"+|"+$/g, "").trim();
    const email = (m[2] ?? "").trim();
    return { name: name || email, email };
  }
  return { name: s, email: s.includes("@") ? s : "" };
}

type RawGmail = {
  messageId?: string;
  threadId?: string;
  sender?: string;
  to?: string;
  subject?: string;
  messageText?: string;
  messageTimestamp?: string;
  labelIds?: string[];
  preview?: { body?: string; subject?: string };
};

export function parseGmailMessages(data: unknown): GmailMessage[] {
  const messages = ((data as { messages?: RawGmail[] } | undefined)?.messages || []) as RawGmail[];
  return messages
    .filter((m) => m.messageId)
    .map((m) => {
      const { name, email } = parseSender(m.sender || "");
      const ts = m.messageTimestamp ? new Date(m.messageTimestamp) : new Date();
      return {
        id: String(m.messageId),
        threadId: String(m.threadId || m.messageId),
        fromName: name,
        fromEmail: email,
        to: m.to || "",
        subject: m.subject || m.preview?.subject || "(sin asunto)",
        text: (m.messageText || m.preview?.body || "").slice(0, 6000),
        date: Number.isNaN(ts.getTime()) ? new Date().toISOString() : ts.toISOString(),
        unread: (m.labelIds || []).includes("UNREAD"),
        labels: m.labelIds || [],
      };
    });
}

type RawEventWrapper = { event?: RawEvent; source_calendar_summary?: string };
type RawEvent = {
  id?: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  hangoutLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: Array<{ email?: string; displayName?: string; self?: boolean }>;
  conferenceData?: { entryPoints?: Array<{ entryPointType?: string; uri?: string }> };
};

export function parseCalendarEvents(data: unknown): GoogleEvent[] {
  const wrappers = ((data as { events?: RawEventWrapper[] } | undefined)?.events || []) as RawEventWrapper[];
  const seen = new Set<string>();
  const out: GoogleEvent[] = [];
  for (const w of wrappers) {
    const e = w.event;
    if (!e?.id || e.status === "cancelled" || seen.has(e.id)) continue;
    const start = e.start?.dateTime || e.start?.date;
    if (!start) continue;
    seen.add(e.id);
    const video = e.conferenceData?.entryPoints?.find((p) => p.entryPointType === "video")?.uri;
    out.push({
      id: e.id,
      title: e.summary || "(sin título)",
      start,
      end: e.end?.dateTime || e.end?.date || start,
      allDay: !e.start?.dateTime,
      meetLink: e.hangoutLink || video || "",
      location: e.location || "",
      htmlLink: e.htmlLink || "",
      attendees: (e.attendees || [])
        .filter((a) => !a.self)
        .map((a) => a.displayName || a.email || "")
        .filter(Boolean)
        .slice(0, 8),
      calendar: w.source_calendar_summary || "",
      description: (e.description || "").slice(0, 600),
    });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/** RFC3339 con offset explícito (Composio lo exige). */
function rfc3339(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, "+00:00");
}

type SummaryRow = {
  event_id?: string;
  title?: string;
  start?: string;
  end?: string;
  is_all_day?: boolean;
  calendar?: string;
  display_url?: string;
};

/** Plan B (respuesta resumida): eventos sin enlace de Meet ni asistentes. */
export function parseCalendarSummary(data: unknown): GoogleEvent[] {
  const rows = ((data as { summary_view?: SummaryRow[] } | undefined)?.summary_view || []) as SummaryRow[];
  const seen = new Set<string>();
  const out: GoogleEvent[] = [];
  for (const r of rows) {
    if (!r.event_id || !r.start || seen.has(r.event_id)) continue;
    seen.add(r.event_id);
    out.push({
      id: r.event_id,
      title: r.title || "(sin título)",
      start: r.start,
      end: r.end || r.start,
      allDay: Boolean(r.is_all_day),
      meetLink: "",
      location: "",
      htmlLink: r.display_url || "",
      attendees: [],
      calendar: r.calendar || "",
      description: "",
    });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/**
 * Una página de correos. Composio guarda respuestas grandes en un archivo remoto en vez de
 * devolverlas, por eso se reintenta con menos mensajes. Una página por petición mantiene cada
 * llamada por debajo de los límites de tiempo de Vercel; el cliente encadena las páginas.
 */
export async function fetchGmailPage(
  apiKey: string,
  opts: { size?: number; pageToken?: string; account?: string } = {}
): Promise<{ messages: GmailMessage[]; nextPageToken?: string; size: number }> {
  let size = Math.min(Math.max(opts.size ?? 10, 1), 10);
  let retried = false;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const data = await executeComposioTool<{ nextPageToken?: string }>(apiKey, "GMAIL_FETCH_EMAILS", {
        max_results: size,
        verbose: true,
        include_payload: false,
        label_ids: ["INBOX"],
        ...(opts.pageToken ? { page_token: opts.pageToken } : {}),
      }, opts.account);
      return { messages: parseGmailMessages(data), nextPageToken: data?.nextPageToken || undefined, size };
    } catch (err) {
      if (err instanceof Error && err.message !== RESPONSE_TOO_LARGE && isTransientComposioError(err.message) && !retried) {
        retried = true; // un único reintento ante fallos momentáneos
        await new Promise((r) => setTimeout(r, 1200));
        attempt--;
        continue;
      }
      if (!(err instanceof Error) || err.message !== RESPONSE_TOO_LARGE || size <= 1) throw err;
      size = size > 5 ? 5 : size > 3 ? 3 : 1;
    }
  }
  throw new Error("No se pudieron leer los correos (respuesta demasiado grande).");
}

async function fetchCalendarEventsFor(apiKey: string, from: Date, to: Date, account?: string): Promise<GoogleEvent[]> {
  const base = {
    time_min: rfc3339(from),
    time_max: rfc3339(to),
    single_events: true,
    max_results_per_calendar: 100,
  };
  try {
    const data = await executeComposioTool(apiKey, "GOOGLECALENDAR_EVENTS_LIST_ALL_CALENDARS", {
      ...base,
      response_detail: "full",
    }, account);
    return parseCalendarEvents(data);
  } catch (err) {
    if (!(err instanceof Error) || err.message !== RESPONSE_TOO_LARGE) throw err;
  }
  const data = await executeComposioTool(apiKey, "GOOGLECALENDAR_EVENTS_LIST_ALL_CALENDARS", {
    ...base,
    response_detail: "minimal",
  }, account);
  return parseCalendarSummary(data);
}

/** Eventos de Google Calendar; si hay varias cuentas conectadas, une las de todas (sin duplicados). */
export async function fetchCalendarEvents(apiKey: string, from: Date, to: Date): Promise<GoogleEvent[]> {
  let accounts = (await listActiveComposioAccounts(apiKey, "googlecalendar")).map((a) => a.id);
  if (accounts.length <= 1) {
    try {
      return await fetchCalendarEventsFor(apiKey, from, to, accounts[0]);
    } catch (err) {
      accounts = err instanceof Error ? parseMultipleAccountsError(err.message) : [];
      if (accounts.length === 0) throw err;
    }
  }
  const lists = await Promise.allSettled(accounts.map((a) => fetchCalendarEventsFor(apiKey, from, to, a)));
  const ok = lists.filter((l): l is PromiseFulfilledResult<GoogleEvent[]> => l.status === "fulfilled");
  if (ok.length === 0) throw (lists[0] as PromiseRejectedResult).reason;
  const seen = new Set<string>();
  return ok
    .flatMap((l) => l.value)
    .filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)))
    .sort((x, y) => x.start.localeCompare(y.start));
}
