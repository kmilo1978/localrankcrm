"use client";

import { useEffect, useState } from "react";
import { Bell, Clock, Heart, Sparkles, X } from "lucide-react";
import {
  type DevelopmentItem,
  type DevelopmentReminder,
  getDevelopmentProgress,
  loadDevelopments,
  saveDevelopments,
} from "@/lib/developments-store";

export const ENCOURAGING_PHRASES = [
  "No necesitas terminarlo todo hoy. Con 15 minutos reales ya avanzaste.",
  "Hecho es mejor que perfecto. Un paso chiquito cuenta muchísimo.",
  "Tu cerebro creativo tiene muchas ideas; hoy elige solo una y dale cariño.",
  "Retomar después de una pausa no es fallar, es seguir construyendo.",
  "Respira hondo. No tienes que correr, solo no te sueltes del hilo.",
  "Lo que ya llevas avanzado vale oro. Terminar te va a dar mucha paz mental.",
  "Un micro-paso de 10 minutos rompe la inercia más fuerte.",
  "Cuidar tu energía también es parte del progreso.",
];

export function pickRandomPhrase(seed?: number): string {
  const idx =
    typeof seed === "number"
      ? Math.abs(seed) % ENCOURAGING_PHRASES.length
      : Math.floor(Math.random() * ENCOURAGING_PHRASES.length);
  return ENCOURAGING_PHRASES[idx] || ENCOURAGING_PHRASES[0]!;
}

interface DueAlert {
  item: DevelopmentItem;
  reminder: DevelopmentReminder;
}

export function DevelopmentReminderPopup({
  onStartTimer,
}: {
  onStartTimer?: (item: DevelopmentItem, minutes: number) => void;
}) {
  const [due, setDue] = useState<DueAlert | null>(null);
  const [phrase, setPhrase] = useState<string>(ENCOURAGING_PHRASES[0]!);
  const [snoozedIds, setSnoozedIds] = useState<Record<string, number>>({});

  useEffect(() => {
    const checkDue = () => {
      const today = new Date().toISOString().slice(0, 10);
      const nowMs = Date.now();
      const items = loadDevelopments();
      for (const item of items) {
        if (item.scale === "done") continue;
        for (const rem of item.reminders) {
          if (rem.done) continue;
          const snoozedUntil = snoozedIds[rem.id] || 0;
          if (nowMs < snoozedUntil) continue;
          if (rem.date && rem.date.slice(0, 10) <= today) {
            setDue({ item, reminder: rem });
            setPhrase(pickRandomPhrase());
            return;
          }
        }
      }
      setDue(null);
    };

    checkDue();
    const timer = window.setInterval(checkDue, 30_000);
    window.addEventListener("localrank-storage", checkDue);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("localrank-storage", checkDue);
    };
  }, [snoozedIds]);

  if (!due) return null;

  const markReminderDone = () => {
    const items = loadDevelopments();
    const now = new Date().toISOString();
    const next = items.map((i) =>
      i.id === due.item.id
        ? {
            ...i,
            updatedAt: now,
            reminders: i.reminders.map((r) =>
              r.id === due.reminder.id ? { ...r, done: true } : r
            ),
          }
        : i
    );
    saveDevelopments(next);
    setDue(null);
  };

  const snoozeTomorrow = () => {
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const items = loadDevelopments();
    const now = new Date().toISOString();
    const next = items.map((i) =>
      i.id === due.item.id
        ? {
            ...i,
            updatedAt: now,
            reminders: i.reminders.map((r) =>
              r.id === due.reminder.id ? { ...r, date: tomorrow } : r
            ),
          }
        : i
    );
    saveDevelopments(next);
    setDue(null);
  };

  const snoozeOneHour = () => {
    setSnoozedIds((prev) => ({ ...prev, [due.reminder.id]: Date.now() + 3_600_000 }));
    setDue(null);
  };

  const progress = getDevelopmentProgress(due.item);

  return (
    <div className="fixed bottom-5 right-5 z-50 w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-white via-indigo-50/50 to-orange-50/50 p-4 shadow-xl">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <Bell className="h-4 w-4" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">
              Recordatorio suave
            </p>
            <h3 className="text-sm font-bold text-slate-800">{due.item.name}</h3>
          </div>
        </div>
        <button
          type="button"
          onClick={snoozeOneHour}
          className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-600"
          title="Recordarme en 1 hora"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-2.5 rounded-xl bg-white/80 px-3 py-2 text-xs text-slate-700 border border-slate-100">
        {due.reminder.note}
        <span className="ml-1 text-slate-400">· {progress}% avance</span>
      </p>

      <div className="mt-2.5 flex items-start gap-2 rounded-xl bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800 border border-emerald-100">
        <Heart className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
        <p className="italic">{phrase}</p>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {onStartTimer && (
          <button
            type="button"
            onClick={() => {
              const target = due.item;
              setDue(null);
              onStartTimer(target, 15);
            }}
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-orange-200 bg-orange-100 px-2.5 py-2 text-xs font-semibold text-orange-800 hover:bg-orange-200/70"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Dedicar 15 min
          </button>
        )}
        <button
          type="button"
          onClick={snoozeTomorrow}
          className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          <Clock className="h-3.5 w-3.5" />
          Mañana
        </button>
        <button
          type="button"
          onClick={markReminderDone}
          className="rounded-xl border border-emerald-200 bg-emerald-100 px-2.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-200/70"
        >
          Listo
        </button>
      </div>
    </div>
  );
}
