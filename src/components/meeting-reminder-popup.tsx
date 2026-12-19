"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, CalendarClock, Clock, Volume2, VolumeX, X } from "lucide-react";
import { loadFromStorage, saveToStorage } from "@/lib/local-storage";

type MeetingReminder = {
  id: string;
  meetingTitle: string;
  meetingDate: string;
  meetingTime: string;
  attendees?: { name: string; email?: string; phone?: string }[];
  customMessage?: string;
  status?: "scheduled" | "sent" | "partial" | "failed";
  remindBefore?: number[];
  autoEnabled?: boolean;
  sentAt?: string;
  createdAt?: string;
  dismissedAt?: string;
};

type ActiveAlert = {
  id: string;
  title: string;
  date: string;
  time: string;
  attendees: string[];
  message: string;
  isTest?: boolean;
};

const DISMISSED_KEY = "meeting_reminder_dismissed_ids";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function toLocalDateInput(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toLocalTimeInput(d: Date) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parseMeetingDateTime(dateStr: string, timeStr: string): Date | null {
  if (!dateStr) return null;
  const safeTime = timeStr && /^\d{2}:\d{2}/.test(timeStr) ? timeStr.slice(0, 5) : "09:00";
  const parsed = new Date(`${dateStr}T${safeTime}:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function playAlertChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [880, 1174.66, 880]; // A5 - D6 - A5 clear bell chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.22);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + idx * 0.22 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.22 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.22);
      osc.stop(ctx.currentTime + idx * 0.22 + 0.48);
    });
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // Browser blocked autoplay until first user gesture
  }
}

export function MeetingReminderPopup() {
  const [activeAlert, setActiveAlert] = useState<ActiveAlert | null>(null);
  const [muted, setMuted] = useState(false);
  const [showCustomReschedule, setShowCustomReschedule] = useState(false);
  const [customDate, setCustomDate] = useState("");
  const [customTime, setCustomTime] = useState("");
  const soundIntervalRef = useRef<number | null>(null);

  const stopSoundLoop = useCallback(() => {
    if (soundIntervalRef.current !== null) {
      window.clearInterval(soundIntervalRef.current);
      soundIntervalRef.current = null;
    }
  }, []);

  const checkDueReminders = useCallback(() => {
    if (activeAlert) return;
    const reminders = loadFromStorage<MeetingReminder[]>("meeting_reminders", []);
    const dismissed = loadFromStorage<Record<string, string>>(DISMISSED_KEY, {});
    const now = Date.now();

    for (const r of reminders) {
      if (r.status === "sent") continue;
      if (r.autoEnabled === false) continue;
      const dt = parseMeetingDateTime(r.meetingDate, r.meetingTime);
      if (!dt) continue;

      const alertSignature = `${r.meetingDate}T${r.meetingTime}`;
      if (dismissed[r.id] === alertSignature) continue;

      // Trigger when we're within 1 minute before meeting time up to 24h after (so missed alerts still show)
      const diffMs = dt.getTime() - now;
      if (diffMs <= 60_000 && diffMs >= -86_400_000) {
        setMuted(false);
        setShowCustomReschedule(false);
        setCustomDate(r.meetingDate);
        setCustomTime(r.meetingTime || "09:00");
        setActiveAlert({
          id: r.id,
          title: r.meetingTitle || "Reunión programada",
          date: r.meetingDate,
          time: r.meetingTime || "09:00",
          attendees: (r.attendees || []).map((a) => a.name).filter(Boolean),
          message: r.customMessage || "",
        });
        return;
      }
    }
  }, [activeAlert]);

  // Poll every 10 seconds
  useEffect(() => {
    checkDueReminders();
    const timer = window.setInterval(checkDueReminders, 10_000);
    return () => window.clearInterval(timer);
  }, [checkDueReminders]);

  // Listen for manual test trigger from Meeting Reminders page
  useEffect(() => {
    const handleTest = () => {
      const now = new Date();
      setMuted(false);
      setShowCustomReschedule(false);
      setCustomDate(toLocalDateInput(now));
      setCustomTime(toLocalTimeInput(new Date(now.getTime() + 15 * 60_000)));
      setActiveAlert({
        id: "__test__",
        title: "Prueba de alerta — Reunión de ejemplo",
        date: toLocalDateInput(now),
        time: toLocalTimeInput(now),
        attendees: ["Tu equipo"],
        message: "Este popup permanecerá abierto con sonido hasta que lo cierres o reprogrames.",
        isTest: true,
      });
    };
    window.addEventListener("localrank-test-meeting-alert", handleTest);
    return () => window.removeEventListener("localrank-test-meeting-alert", handleTest);
  }, []);

  // Repeating sound while popup is open
  useEffect(() => {
    stopSoundLoop();
    if (!activeAlert || muted) return;
    playAlertChime();
    soundIntervalRef.current = window.setInterval(() => {
      playAlertChime();
    }, 10_000);
    return stopSoundLoop;
  }, [activeAlert, muted, stopSoundLoop]);

  function dismissAlert() {
    if (!activeAlert) return;
    stopSoundLoop();
    if (!activeAlert.isTest) {
      const dismissed = loadFromStorage<Record<string, string>>(DISMISSED_KEY, {});
      dismissed[activeAlert.id] = `${activeAlert.date}T${activeAlert.time}`;
      saveToStorage(DISMISSED_KEY, dismissed);
    }
    setActiveAlert(null);
  }

  function rescheduleMinutes(minutesToAdd: number) {
    if (!activeAlert) return;
    const target = new Date(Date.now() + minutesToAdd * 60_000);
    applyReschedule(toLocalDateInput(target), toLocalTimeInput(target));
  }

  function rescheduleTomorrowSameTime() {
    if (!activeAlert) return;
    const base = parseMeetingDateTime(activeAlert.date, activeAlert.time) || new Date();
    const target = new Date(base.getTime() + 86_400_000);
    applyReschedule(toLocalDateInput(target), activeAlert.time || toLocalTimeInput(target));
  }

  function applyReschedule(newDate: string, newTime: string) {
    if (!activeAlert || !newDate || !newTime) return;
    stopSoundLoop();

    if (!activeAlert.isTest) {
      const reminders = loadFromStorage<MeetingReminder[]>("meeting_reminders", []);
      const updated = reminders.map((r) =>
        r.id === activeAlert.id
          ? {
              ...r,
              meetingDate: newDate,
              meetingTime: newTime,
              status: "scheduled" as const,
              autoEnabled: true,
            }
          : r
      );
      saveToStorage("meeting_reminders", updated);
      const dismissed = loadFromStorage<Record<string, string>>(DISMISSED_KEY, {});
      delete dismissed[activeAlert.id];
      saveToStorage(DISMISSED_KEY, dismissed);
      window.dispatchEvent(new Event("localrank-meeting-reminders-updated"));
    }

    setActiveAlert(null);
  }

  if (!activeAlert) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="meeting-alert-title"
    >
      <div className="w-full max-w-md rounded-2xl border-2 border-amber-400 bg-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 bg-amber-500 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <BellRing className="h-5 w-5 shrink-0 animate-bounce" />
            <span className="font-bold text-sm truncate">
              {activeAlert.isTest ? "Prueba de Alerta de Reunión" : "¡Recordatorio de Reunión!"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="rounded-lg bg-white/20 p-1.5 hover:bg-white/30"
              title={muted ? "Activar sonido" : "Silenciar"}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={dismissAlert}
              className="rounded-lg bg-white/20 p-1.5 hover:bg-white/30"
              title="Cerrar alerta"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <div>
            <h3 id="meeting-alert-title" className="text-lg font-bold text-gray-900">
              {activeAlert.title}
            </h3>
            <p className="mt-1 flex items-center gap-2 text-sm text-gray-600">
              <Clock className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                {activeAlert.date} · {activeAlert.time}
              </span>
            </p>
            {activeAlert.attendees.length > 0 && (
              <p className="mt-1 text-xs text-gray-500">
                Asistentes: {activeAlert.attendees.join(", ")}
              </p>
            )}
            {activeAlert.message && (
              <p className="mt-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-950">
                {activeAlert.message}
              </p>
            )}
          </div>

          {/* Quick Reschedule */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5 text-brand" />
              Reprogramar rápido
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => rescheduleMinutes(5)}
                className="rounded-lg border px-2 py-2 text-xs font-medium hover:bg-gray-50"
              >
                +5 min
              </button>
              <button
                type="button"
                onClick={() => rescheduleMinutes(10)}
                className="rounded-lg border px-2 py-2 text-xs font-medium hover:bg-gray-50"
              >
                +10 min
              </button>
              <button
                type="button"
                onClick={() => rescheduleMinutes(30)}
                className="rounded-lg border px-2 py-2 text-xs font-medium hover:bg-gray-50"
              >
                +30 min
              </button>
              <button
                type="button"
                onClick={() => rescheduleMinutes(60)}
                className="rounded-lg border px-2 py-2 text-xs font-medium hover:bg-gray-50"
              >
                +1 hora
              </button>
              <button
                type="button"
                onClick={rescheduleTomorrowSameTime}
                className="col-span-2 rounded-lg border px-2 py-2 text-xs font-medium hover:bg-gray-50"
              >
                Mañana misma hora
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowCustomReschedule((v) => !v)}
              className="text-xs font-medium text-brand hover:underline"
            >
              {showCustomReschedule ? "Ocultar fecha y hora exacta" : "Elegir otra fecha y hora..."}
            </button>

            {showCustomReschedule && (
              <div className="flex flex-wrap gap-2 pt-1">
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="flex-1 min-w-[130px] rounded-lg border px-2.5 py-1.5 text-xs focus:border-brand focus:outline-none"
                />
                <input
                  type="time"
                  value={customTime}
                  onChange={(e) => setCustomTime(e.target.value)}
                  className="w-28 rounded-lg border px-2.5 py-1.5 text-xs focus:border-brand focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => applyReschedule(customDate, customTime)}
                  className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
                >
                  Guardar
                </button>
              </div>
            )}
          </div>

          {/* Sticky notice + Dismiss */}
          <div className="flex items-center justify-between gap-3 border-t pt-3">
            <span className="text-[11px] text-gray-500">
              Esta ventana no se cierra sola.
            </span>
            <button
              type="button"
              onClick={dismissAlert}
              className="rounded-lg bg-gray-900 px-4 py-2 text-xs font-semibold text-white hover:bg-gray-800"
            >
              Cerrar / Entendido
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
