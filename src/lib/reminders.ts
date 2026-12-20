import { loadFromStorage, saveToStorage } from "@/lib/local-storage";

export type ReminderRepeat = "none" | "daily" | "weekly" | "monthly";

export type Reminder = {
  id: string;
  title: string;
  description: string;
  /** Hora LOCAL en formato de <input type="datetime-local">: "YYYY-MM-DDTHH:mm". */
  dateTime: string;
  repeat: ReminderRepeat;
  /** Reproduce un sonido de campana mientras el popup está abierto. */
  sound: boolean;
  /** Muestra el popup al llegar la hora. Si es false, solo queda marcado como vencido en la lista. */
  popup?: boolean;
  active: boolean;
  dismissed: boolean;
  createdAt: string;
};

export const REMINDERS_KEY = "reminders_v2";

const pad = (n: number) => String(n).padStart(2, "0");

/** Formatea una fecha en hora LOCAL como "YYYY-MM-DDTHH:mm" (toISOString() daría UTC y desfasa). */
export function toLocalDateTime(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Interpreta "YYYY-MM-DDTHH:mm" como hora local. */
export function parseLocalDateTime(value: string): Date {
  return new Date(value.length === 16 ? `${value}:00` : value);
}

export function loadReminders<T = Reminder[]>(fallback: T): T {
  return loadFromStorage<T>(REMINDERS_KEY, fallback);
}

export function saveReminders(list: Reminder[]): void {
  saveToStorage(REMINDERS_KEY, list);
}

/** Recordatorios activos cuya hora ya llegó (o pasó), del más antiguo al más reciente. */
export function getDueReminders(list: Reminder[], now: Date = new Date()): Reminder[] {
  return list
    .filter((r) => r.active && !r.dismissed && parseLocalDateTime(r.dateTime).getTime() <= now.getTime())
    .sort((a, b) => a.dateTime.localeCompare(b.dateTime));
}

/** Los que deben mostrar popup (por defecto sí; solo se omite con popup === false). */
export function getPopupReminders(list: Reminder[], now: Date = new Date()): Reminder[] {
  return getDueReminders(list, now).filter((r) => r.popup !== false);
}

function addRepeat(d: Date, repeat: Exclude<ReminderRepeat, "none">): Date {
  const next = new Date(d);
  if (repeat === "daily") next.setDate(next.getDate() + 1);
  else if (repeat === "weekly") next.setDate(next.getDate() + 7);
  else next.setMonth(next.getMonth() + 1);
  return next;
}

/**
 * Próxima ocurrencia FUTURA de un recordatorio repetitivo. Avanza tantas veces como haga falta,
 * así un recordatorio diario olvidado por una semana no vuelve a saltar de inmediato.
 */
export function nextOccurrence(dateTime: string, repeat: Exclude<ReminderRepeat, "none">, now: Date = new Date()): string {
  let next = addRepeat(parseLocalDateTime(dateTime), repeat);
  let guard = 0;
  while (next.getTime() <= now.getTime() && guard++ < 1000) next = addRepeat(next, repeat);
  return toLocalDateTime(next);
}

/** "Entendido": si repite, pasa a su próxima ocurrencia; si no, se archiva. */
export function dismissReminder(list: Reminder[], id: string, now: Date = new Date()): Reminder[] {
  return list.map((r) => {
    if (r.id !== id) return r;
    if (r.repeat !== "none") {
      return { ...r, dateTime: nextOccurrence(r.dateTime, r.repeat, now), dismissed: false };
    }
    return { ...r, dismissed: true, active: false };
  });
}

export function snoozeReminder(list: Reminder[], id: string, minutes: number, now: Date = new Date()): Reminder[] {
  const when = toLocalDateTime(new Date(now.getTime() + minutes * 60_000));
  return list.map((r) => (r.id === id ? { ...r, dateTime: when, dismissed: false } : r));
}

export function rescheduleToTomorrow(list: Reminder[], id: string, now: Date = new Date()): Reminder[] {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  return list.map((r) => (r.id === id ? { ...r, dateTime: toLocalDateTime(tomorrow), dismissed: false } : r));
}

/** Texto corto: "Ahora", "Hace 5 min", "Hace 2 h", "Hace 3 días". */
export function describeOverdue(dateTime: string, now: Date = new Date()): string {
  const diffMin = Math.floor((now.getTime() - parseLocalDateTime(dateTime).getTime()) / 60_000);
  if (diffMin < 1) return "Ahora";
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const h = Math.floor(diffMin / 60);
  if (h < 24) return `Hace ${h} h`;
  const d = Math.floor(h / 24);
  return `Hace ${d} ${d === 1 ? "día" : "días"}`;
}
