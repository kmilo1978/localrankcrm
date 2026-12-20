"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, CalendarClock, Clock, Repeat, Volume2, VolumeX } from "lucide-react";
import { installAudioUnlock, isAudioReady, playChime, unlockAudio, vibrate } from "@/lib/alert-sound";
import {
  REMINDERS_KEY,
  type Reminder,
  describeOverdue,
  dismissReminder,
  getPopupReminders,
  loadReminders,
  parseLocalDateTime,
  rescheduleToTomorrow,
  saveReminders,
  snoozeReminder,
} from "@/lib/reminders";
import { cn } from "@/lib/utils";

const CHECK_EVERY_MS = 15_000;
const SOUND_EVERY_MS = 6_000;
const SOUND_MAX_REPEATS = 20; // ~2 min; después queda solo el popup

const REPEAT_TEXT = {
  daily: "mañana",
  weekly: "en 7 días",
  monthly: "el próximo mes",
} as const;

/**
 * Popup global de Recordatorios: funciona en cualquier pantalla de la app (no solo en /reminders),
 * suena mientras está abierto, se adapta al celular como hoja inferior y no se cierra solo.
 */
export function ReminderPopup() {
  const [current, setCurrent] = useState<Reminder | null>(null);
  const [pending, setPending] = useState(0);
  const [muted, setMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const currentIdRef = useRef<string | null>(null);
  const notifiedRef = useRef<Set<string>>(new Set());

  currentIdRef.current = current?.id ?? null;

  const check = useCallback(() => {
    const due = getPopupReminders(loadReminders<Reminder[]>([]));
    setPending(Math.max(0, due.length - 1));
    setNow(new Date());
    const stillThere = currentIdRef.current && due.find((r) => r.id === currentIdRef.current);
    if (stillThere) {
      // Mismo recordatorio (puede haberse editado desde otra pestaña).
      setCurrent(stillThere);
      return;
    }
    const next = due[0] ?? null;
    if (next && next.id !== currentIdRef.current) {
      setMuted(false);
      setAudioBlocked(false);
    }
    setCurrent(next);
  }, []);

  // Revisión periódica + al volver a la pestaña + cuando cambian los recordatorios.
  useEffect(() => {
    installAudioUnlock();
    check();
    const interval = window.setInterval(check, CHECK_EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    const onStorage = (e: Event) => {
      const key = (e as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || key === REMINDERS_KEY) check();
    };
    const onNativeStorage = (e: StorageEvent) => {
      if (e.key && e.key.endsWith(REMINDERS_KEY)) check();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", check);
    window.addEventListener("localrank-storage", onStorage);
    window.addEventListener("storage", onNativeStorage);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", check);
      window.removeEventListener("localrank-storage", onStorage);
      window.removeEventListener("storage", onNativeStorage);
    };
  }, [check]);

  // Notificación del sistema si la pestaña está en segundo plano (solo con permiso ya concedido).
  useEffect(() => {
    if (!current) return;
    const sig = `${current.id}@${current.dateTime}`;
    if (notifiedRef.current.has(sig)) return;
    notifiedRef.current.add(sig);
    if (
      typeof document !== "undefined" &&
      document.hidden &&
      typeof Notification !== "undefined" &&
      Notification.permission === "granted"
    ) {
      try {
        new Notification(current.title, { body: current.description || "Recordatorio", tag: sig });
      } catch {
        // Algunos navegadores móviles solo permiten notificaciones vía service worker.
      }
    }
  }, [current]);

  // Sonido + vibración mientras el popup está abierto.
  const soundOn = !!current && current.sound && !muted;
  const soundKey = current ? `${current.id}@${current.dateTime}` : "";
  useEffect(() => {
    if (!soundOn) return;
    let count = 0;
    const ring = () => {
      const ok = playChime();
      setAudioBlocked(!ok);
      if (ok) vibrate();
    };
    ring();
    const id = window.setInterval(() => {
      count += 1;
      if (count >= SOUND_MAX_REPEATS) {
        window.clearInterval(id);
        return;
      }
      ring();
    }, SOUND_EVERY_MS);
    return () => window.clearInterval(id);
  }, [soundOn, soundKey]);

  // Bloquea el scroll de fondo mientras el popup está abierto.
  useEffect(() => {
    if (!current) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [current]);

  const apply = (fn: (list: Reminder[]) => Reminder[]) => {
    saveReminders(fn(loadReminders<Reminder[]>([])));
    setCurrent(null);
    currentIdRef.current = null;
    check();
  };

  const enableSound = () => {
    unlockAudio();
    // El contexto se reanuda de forma asíncrona: reintenta enseguida.
    window.setTimeout(() => {
      if (isAudioReady()) {
        setAudioBlocked(!playChime());
      }
    }, 120);
  };

  if (!current) return null;

  const when = parseLocalDateTime(current.dateTime);
  const overdue = describeOverdue(current.dateTime, now);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="reminder-popup-title"
      aria-describedby="reminder-popup-desc"
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 md:items-center md:p-4"
    >
      <div
        className={cn(
          "relative w-full max-h-[92dvh] overflow-y-auto overscroll-contain bg-white text-center shadow-2xl",
          "rounded-t-3xl px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]",
          "md:max-w-sm md:rounded-2xl md:px-6 md:pt-6 md:pb-6"
        )}
      >
        {/* Asa visual de hoja inferior (solo móvil) */}
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-gray-300 md:hidden" aria-hidden />

        {current.sound && (
          <button
            type="button"
            onClick={() => {
              setMuted((m) => !m);
            }}
            aria-label={muted ? "Activar sonido" : "Silenciar"}
            aria-pressed={muted}
            className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 md:top-4"
          >
            {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>
        )}

        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 motion-safe:animate-pulse">
          <BellRing className="h-8 w-8 text-amber-600" />
        </div>

        <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-amber-700">
          Recordatorio{pending > 0 ? ` · +${pending} más` : ""}
        </p>
        <h2
          id="reminder-popup-title"
          className="mb-1 break-words text-lg font-bold leading-snug text-gray-900"
        >
          {current.title}
        </h2>
        {current.description && (
          <p id="reminder-popup-desc" className="mb-2 break-words text-sm text-gray-600">
            {current.description}
          </p>
        )}
        <p className="mb-1 flex items-center justify-center gap-1.5 text-xs text-gray-500">
          <Clock className="h-3.5 w-3.5" />
          {when.toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })} · {overdue}
        </p>
        {current.repeat !== "none" && (
          <p className="mb-1 flex items-center justify-center gap-1 text-xs text-blue-600">
            <Repeat className="h-3 w-3" />
            Se repetirá {REPEAT_TEXT[current.repeat]}
          </p>
        )}

        {audioBlocked && current.sound && !muted && (
          <button
            type="button"
            onClick={enableSound}
            className="mt-2 w-full rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800"
          >
            🔇 El navegador bloqueó el sonido — toca aquí para activarlo
          </button>
        )}

        <button
          type="button"
          autoFocus
          onClick={() => apply((l) => dismissReminder(l, current.id))}
          className="mt-4 min-h-12 w-full rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-hover"
        >
          ✓ Entendido
        </button>

        {/* grid-cols-[repeat(...)] porque globals.css fuerza .grid-cols-3 a 1 columna en móvil */}
        <div className="mt-2 grid grid-cols-[repeat(3,minmax(0,1fr))] gap-2">
          {[5, 15, 60].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => apply((l) => snoozeReminder(l, current.id, m))}
              className="min-h-11 rounded-xl border py-2 text-xs font-medium hover:bg-gray-50"
            >
              ⏰ {m === 60 ? "1 hora" : `${m} min`}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => apply((l) => rescheduleToTomorrow(l, current.id))}
          className="mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 py-2 text-xs font-medium text-amber-700 hover:bg-amber-100"
        >
          <CalendarClock className="h-3.5 w-3.5" />
          Reprogramar para mañana 9:00
        </button>

        <p className="mt-3 text-[10px] text-gray-400">
          Este aviso no se cierra solo: ciérralo o pospónlo.
        </p>
      </div>
    </div>
  );
}
