"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, ExternalLink, Loader2, Plus, RefreshCw, Video, X } from "lucide-react";
import { generateId, loadFromStorage, saveToStorage } from "@/lib/local-storage";
import { GOOGLE_EVENTS_KEY, getSavedComposioKey, loadGoogleEvents, syncCalendar } from "@/lib/composio-client";
import type { GoogleEvent } from "@/lib/composio-google";

type Appointment = {
  id: string;
  title: string;
  date: string;
  time: string;
  duration: string;
  calendarId: string;
  contact: string;
  type: "appointment" | "payment_reminder" | "reminder";
  notes: string;
  done: boolean;
};

type AgendaItem = {
  id: string;
  title: string;
  time: string;
  allDay: boolean;
  source: "google" | "local";
  contact?: string;
  meetLink?: string;
  location?: string;
  done?: boolean;
};

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const WEEKDAYS = ["L", "M", "X", "J", "V", "S", "D"];

/** Días (YYYY-MM-DD, hora local) que cubre un evento de Google. */
export function googleEventDays(e: GoogleEvent): string[] {
  if (!e.allDay) {
    const d = new Date(e.start);
    return Number.isNaN(d.getTime()) ? [] : [dayKey(d)];
  }
  // Todo el día: el fin es exclusivo
  const out: string[] = [];
  const start = new Date(`${e.start}T00:00:00`);
  const end = new Date(`${e.end}T00:00:00`);
  for (let d = new Date(start), guard = 0; d < end && guard < 31; d.setDate(d.getDate() + 1), guard++) out.push(dayKey(d));
  return out.length ? out : [e.start];
}

export function InboxCalendarPanel({ contactName, onClose }: { contactName?: string; onClose: () => void }) {
  const pathname = usePathname() || "";
  const calendarHref = pathname.startsWith("/preview") ? "/preview/calendar" : "/calendar";

  const today = useMemo(() => new Date(), []);
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState(dayKey(today));
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [googleEvents, setGoogleEvents] = useState<GoogleEvent[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ title: "", time: "10:00", contact: contactName || "" });

  const reload = useCallback(() => {
    setAppointments(loadFromStorage<Appointment[]>("calendar_appointments", []));
    setGoogleEvents(loadGoogleEvents());
  }, []);

  useEffect(() => {
    reload();
    const onStorage = (e: Event) => {
      const key = (e as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || key === "calendar_appointments" || key === GOOGLE_EVENTS_KEY) reload();
    };
    window.addEventListener("localrank-storage", onStorage);
    return () => window.removeEventListener("localrank-storage", onStorage);
  }, [reload]);

  useEffect(() => {
    setForm((f) => ({ ...f, contact: contactName || "" }));
  }, [contactName]);

  // Agenda por día (citas locales + reuniones de Google)
  const byDay = useMemo(() => {
    const map = new Map<string, AgendaItem[]>();
    const push = (day: string, item: AgendaItem) => map.set(day, [...(map.get(day) || []), item]);
    for (const a of appointments) {
      push(a.date, { id: a.id, title: a.title, time: a.time, allDay: !a.time, source: "local", contact: a.contact, done: a.done });
    }
    for (const e of googleEvents) {
      const time = e.allDay ? "" : new Date(e.start).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit", hour12: false });
      for (const day of googleEventDays(e)) {
        push(day, { id: `g_${e.id}_${day}`, title: e.title, time, allDay: e.allDay, source: "google", meetLink: e.meetLink, location: e.location, contact: e.attendees.slice(0, 2).join(", ") });
      }
    }
    for (const list of map.values()) list.sort((a, b) => (a.allDay === b.allDay ? a.time.localeCompare(b.time) : a.allDay ? -1 : 1));
    return map;
  }, [appointments, googleEvents]);

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7; // semana empieza en lunes
    const total = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const out: (string | null)[] = Array(offset).fill(null);
    for (let d = 1; d <= total; d++) out.push(`${month.getFullYear()}-${pad(month.getMonth() + 1)}-${pad(d)}`);
    while (out.length % 7) out.push(null);
    return out;
  }, [month]);

  const todayKey = dayKey(today);
  const dayItems = byDay.get(selected) || [];
  const upcoming = useMemo(
    () =>
      [...byDay.entries()]
        .filter(([day]) => day >= todayKey)
        .sort(([a], [b]) => a.localeCompare(b))
        .flatMap(([day, items]) => items.filter((i) => !i.done).map((i) => ({ day, ...i })))
        .filter((i, idx, arr) => arr.findIndex((x) => x.title === i.title && x.day === i.day && x.time === i.time) === idx)
        .slice(0, 5),
    [byDay, todayKey]
  );

  async function sync() {
    if (!getSavedComposioKey()) {
      setMsg("Guarda tu API key de Composio en Ajustes → Conectores para traer Google Calendar.");
      return;
    }
    setSyncing(true);
    setMsg("");
    const r = await syncCalendar();
    setSyncing(false);
    setMsg(r.ok ? `Google Calendar sincronizado (${r.count} evento(s)).` : r.error || "No se pudo sincronizar.");
    reload();
  }

  function addAppointment() {
    const title = form.title.trim();
    if (!title) return;
    const calendars = loadFromStorage<{ id: string }[]>("calendars", []);
    const appt: Appointment = {
      id: generateId(),
      title,
      date: selected,
      time: form.time,
      duration: "",
      calendarId: calendars[0]?.id || "cal1",
      contact: form.contact.trim(),
      type: "appointment",
      notes: "",
      done: false,
    };
    const next = [...loadFromStorage<Appointment[]>("calendar_appointments", []), appt];
    saveToStorage("calendar_appointments", next);
    setAppointments(next);
    setForm((f) => ({ ...f, title: "" }));
    setShowAdd(false);
    setMsg("Cita agregada al calendario.");
  }

  const selectedLabel = new Date(`${selected}T00:00:00`).toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" });

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40 xl:hidden" onClick={onClose} />
      <aside
        aria-label="Calendario"
        className="fixed inset-y-0 right-0 z-50 flex w-96 max-w-full shrink-0 flex-col overflow-y-auto border-l bg-card shadow-xl xl:static xl:z-auto xl:max-w-[24rem] xl:shadow-none"
      >
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <CalendarDays className="h-4 w-4 text-brand" />
            Calendario
          </h2>
          <div className="flex items-center gap-1">
            <button
              onClick={() => void sync()}
              disabled={syncing}
              className="rounded p-1.5 text-muted-foreground hover:bg-muted disabled:opacity-50"
              title="Sincronizar Google Calendar"
              aria-label="Sincronizar Google Calendar"
            >
              {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            </button>
            <Link href={calendarHref} className="rounded p-1.5 text-muted-foreground hover:bg-muted" title="Abrir calendario completo" aria-label="Abrir calendario completo">
              <ExternalLink className="h-4 w-4" />
            </Link>
            <button onClick={onClose} className="rounded p-1.5 text-muted-foreground hover:bg-muted" aria-label="Cerrar calendario">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-4 p-4">
          {msg && <p className="rounded border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">{msg}</p>}

          {/* Mes */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="rounded p-1 hover:bg-muted" aria-label="Mes anterior">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <p className="text-sm font-semibold">
                {MONTHS[month.getMonth()]} {month.getFullYear()}
              </p>
              <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="rounded p-1 hover:bg-muted" aria-label="Mes siguiente">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] gap-0.5 text-center text-[10px] text-muted-foreground">
              {WEEKDAYS.map((w) => (
                <div key={w} className="py-1 font-medium">{w}</div>
              ))}
              {cells.map((day, i) => {
                if (!day) return <div key={`e${i}`} />;
                const items = byDay.get(day) || [];
                const isToday = day === todayKey;
                const isSel = day === selected;
                const hasGoogle = items.some((x) => x.source === "google");
                return (
                  <button
                    key={day}
                    onClick={() => setSelected(day)}
                    aria-label={`${day}${items.length ? `, ${items.length} evento(s)` : ""}`}
                    className={`relative !min-h-0 aspect-square rounded-md text-xs ${
                      isSel ? "bg-brand text-white" : isToday ? "bg-brand/10 font-bold text-brand" : "text-foreground hover:bg-muted"
                    }`}
                  >
                    {Number(day.slice(8))}
                    {items.length > 0 && (
                      <span className={`absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${isSel ? "bg-white" : hasGoogle ? "bg-blue-500" : "bg-amber-500"}`} />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Agenda del día */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold capitalize">{selectedLabel}</h3>
              <button onClick={() => setShowAdd((v) => !v)} className="flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium hover:bg-muted">
                <Plus className="h-3 w-3" />
                Cita
              </button>
            </div>

            {showAdd && (
              <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
                <input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Título (ej: Demo con cliente)"
                  className="w-full rounded border bg-background px-2 py-1.5 text-xs focus:border-brand focus:outline-none"
                />
                <div className="flex gap-2">
                  <input
                    type="time"
                    value={form.time}
                    onChange={(e) => setForm({ ...form, time: e.target.value })}
                    className="rounded border bg-background px-2 py-1.5 text-xs"
                  />
                  <input
                    value={form.contact}
                    onChange={(e) => setForm({ ...form, contact: e.target.value })}
                    placeholder="Contacto"
                    className="min-w-0 flex-1 rounded border bg-background px-2 py-1.5 text-xs focus:border-brand focus:outline-none"
                  />
                </div>
                <button onClick={addAppointment} disabled={!form.title.trim()} className="rounded bg-brand px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">
                  Guardar cita
                </button>
              </div>
            )}

            {dayItems.length === 0 ? (
              <p className="text-xs text-muted-foreground">Sin eventos este día.</p>
            ) : (
              <ul className="space-y-1.5">
                {dayItems.map((it) => (
                  <li key={it.id} className="flex items-start gap-2 rounded-lg border bg-background p-2.5">
                    <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${it.source === "google" ? "bg-blue-500" : "bg-amber-500"}`} />
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-xs font-medium ${it.done ? "line-through opacity-60" : ""}`}>{it.title}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {it.allDay ? "Todo el día" : it.time}
                        {it.contact ? ` · ${it.contact}` : ""}
                        {it.location ? ` · ${it.location}` : ""}
                      </p>
                    </div>
                    {it.meetLink && (
                      <a href={it.meetLink} target="_blank" rel="noopener noreferrer" className="flex shrink-0 items-center gap-1 rounded bg-blue-600 px-2 py-1 text-[10px] font-medium text-white">
                        <Video className="h-3 w-3" />
                        Unirse
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Próximos */}
          {upcoming.length > 0 && (
            <div className="space-y-2 border-t pt-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Próximos</h3>
              <ul className="space-y-1">
                {upcoming.map((u) => (
                  <li key={`${u.day}${u.id}`}>
                    <button onClick={() => { setSelected(u.day); setMonth(new Date(`${u.day}T00:00:00`.slice(0, 7) + "-01T00:00:00")); }} className="flex w-full items-center gap-2 rounded px-1 py-1 text-left text-xs hover:bg-muted">
                      <span className="w-14 shrink-0 text-[10px] text-muted-foreground">
                        {new Date(`${u.day}T00:00:00`).toLocaleDateString("es", { day: "2-digit", month: "short" })}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{u.title}</span>
                      <span className="shrink-0 text-[10px] text-muted-foreground">{u.allDay ? "" : u.time}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-[10px] text-muted-foreground">
            <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-blue-500" />Google Calendar
            <span className="mx-1 ml-3 inline-block h-1.5 w-1.5 rounded-full bg-amber-500" />Citas del CRM
          </p>
        </div>
      </aside>
    </>
  );
}
