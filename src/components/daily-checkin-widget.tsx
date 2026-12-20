"use client";

import { useEffect, useMemo, useState } from "react";
import { Calendar, CheckCircle2, Sparkles } from "lucide-react";
import { loadFromStorage, saveToStorage } from "@/lib/local-storage";

interface DailyEntry {
  date: string; // YYYY-MM-DD
  interest: string;
  seeking: string;
  savedAt: string;
}

const STORAGE_KEY = "daily_checkin_v1";

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function DailyCheckinWidget() {
  const [entries, setEntries] = useState<Record<string, DailyEntry>>({});
  const [interest, setInterest] = useState("");
  const [seeking, setSeeking] = useState("");
  const [mounted, setMounted] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const todayKey = useMemo(() => getTodayKey(), []);
  const monthPrefix = todayKey.slice(0, 7);

  useEffect(() => {
    const stored = loadFromStorage<Record<string, DailyEntry>>(STORAGE_KEY, {});
    setEntries(stored || {});
    if (stored?.[todayKey]) {
      setInterest(stored[todayKey].interest || "");
      setSeeking(stored[todayKey].seeking || "");
    }
    setMounted(true);

    const onStorage = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.key === STORAGE_KEY) {
        const next = loadFromStorage<Record<string, DailyEntry>>(STORAGE_KEY, {});
        setEntries(next || {});
      }
    };
    window.addEventListener("localrank-storage", onStorage);
    return () => window.removeEventListener("localrank-storage", onStorage);
  }, [todayKey]);

  const monthEntries = useMemo(() => {
    return Object.values(entries)
      .filter((e) => e.date.startsWith(monthPrefix))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [entries, monthPrefix]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!interest.trim() && !seeking.trim()) return;
    const next: Record<string, DailyEntry> = {
      ...entries,
      [todayKey]: {
        date: todayKey,
        interest: interest.trim(),
        seeking: seeking.trim(),
        savedAt: new Date().toISOString(),
      },
    };
    setEntries(next);
    saveToStorage(STORAGE_KEY, next);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  };

  if (!mounted) return null;

  return (
    <section className="min-w-0 rounded-2xl border border-indigo-100 bg-gradient-to-br from-sky-50/50 via-white to-indigo-50/40 p-4 shadow-2xs">
      <div className="mb-3 flex items-start justify-between gap-2 md:items-center">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-800">Enfoque diario</h2>
            <p className="text-[11px] text-slate-500">
              Hoy: <strong>{todayKey}</strong> · Récord este mes:{" "}
              <strong className="whitespace-nowrap text-emerald-700">{monthEntries.length} día(s)</strong>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          aria-expanded={showHistory}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          <Calendar className="h-3.5 w-3.5 text-sky-600" />
          {/* Móvil: etiqueta corta para que quepa junto al título */}
          <span className="sm:hidden">{showHistory ? "Ocultar" : `Récord (${monthEntries.length})`}</span>
          <span className="hidden sm:inline">
            {showHistory ? "Ocultar récord del mes" : `Ver récord (${monthEntries.length})`}
          </span>
        </button>
      </div>

      <form onSubmit={handleSave} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            ¿Qué interés tienes hoy?
          </label>
          <input
            type="text"
            value={interest}
            onChange={(e) => setInterest(e.target.value)}
            placeholder="Ej: Terminar el radar, probar la app en feria..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-300"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            ¿Qué estás buscando hoy?
          </label>
          <input
            type="text"
            value={seeking}
            onChange={(e) => setSeeking(e.target.value)}
            placeholder="Ej: Paz mental, 1 avance real, validar una idea..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-300"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-100 px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-200/70"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {savedToast ? "¡Guardado!" : "Guardar hoy"}
        </button>
      </form>

      {showHistory && (
        <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto overscroll-contain border-t border-indigo-100 pt-3">
          {monthEntries.length === 0 ? (
            <p className="text-center text-xs text-slate-400">
              Aún no hay registros este mes. Guarda tu primer enfoque hoy.
            </p>
          ) : (
            monthEntries.map((entry) => (
              <div
                key={entry.date}
                className="break-words rounded-xl border border-slate-100 bg-white/80 px-3 py-2 text-xs"
              >
                <p className="font-semibold text-slate-800">{entry.date}</p>
                {entry.interest && (
                  <p className="text-slate-600">
                    <strong>Interés:</strong> {entry.interest}
                  </p>
                )}
                {entry.seeking && (
                  <p className="text-slate-600">
                    <strong>Buscando:</strong> {entry.seeking}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
