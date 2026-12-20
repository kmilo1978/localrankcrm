"use client";

import { CalendarClock } from "lucide-react";
import {
  type DevelopmentAction,
  TIMELINE_STYLE,
  type TimelineInfo,
  addDaysToDay,
  getTimelineInfo,
  parseDay,
  todayDayMs,
} from "@/lib/developments-store";
import { cn } from "@/lib/utils";

const PRESETS = [7, 15, 30, 60, 90];

function fmt(ms: number): string {
  return new Date(ms).toLocaleDateString("es-CO", { day: "numeric", month: "short" });
}

/** Etiqueta compacta de plazo para la tarjeta: "Quedan 5 d", "Atrasado 3 d"... */
export function DeadlineBadge({ info }: { info: TimelineInfo }) {
  if (info.state === "none") return null;
  const style = TIMELINE_STYLE[info.state];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
        style.badge
      )}
      title={`Fecha máxima: ${fmt(info.endMs)}`}
    >
      <CalendarClock className="h-3 w-3" />
      {info.label}
    </span>
  );
}

interface DevelopmentTimelineProps {
  startDate?: string;
  deadline?: string;
  createdAt?: string;
  progress: number;
  done: boolean;
  actions?: DevelopmentAction[];
  onChange: (changes: { startDate?: string; deadline?: string }) => void;
}

/**
 * Timeline del desarrollo: inicio, fecha máxima para terminar, barra de avance real
 * contra el tiempo consumido, y los pasos con fecha límite como hitos.
 */
export function DevelopmentTimeline({
  startDate,
  deadline,
  createdAt,
  progress,
  done,
  actions = [],
  onChange,
}: DevelopmentTimelineProps) {
  const info = getTimelineInfo({ startDate, deadline, createdAt, progress, done });
  const style = info.state === "none" ? null : TIMELINE_STYLE[info.state];
  const span = Math.max(1, info.endMs - info.startMs);
  const today = todayDayMs();

  const milestones = actions
    .map((a) => ({ a, ms: parseDay(a.dueDate) }))
    .filter((m): m is { a: DevelopmentAction; ms: number } => m.ms !== null)
    .sort((x, y) => x.ms - y.ms);

  const pos = (ms: number) => Math.max(0, Math.min(100, ((ms - info.startMs) / span) * 100));
  const base = parseDay(startDate) ?? today;

  return (
    <div className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
      <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2">
        <label className="min-w-0 text-[11px] font-medium text-slate-600">
          Inicio
          <input
            type="date"
            value={startDate || ""}
            onChange={(e) => onChange({ startDate: e.target.value || undefined, deadline })}
            className="mt-1 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800"
          />
        </label>
        <label className="min-w-0 text-[11px] font-medium text-slate-600">
          Fecha máxima para terminar
          <input
            type="date"
            value={deadline || ""}
            onChange={(e) => onChange({ startDate, deadline: e.target.value || undefined })}
            className="mt-1 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-slate-500">Plazo rápido:</span>
        {PRESETS.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => onChange({ startDate, deadline: addDaysToDay(base, d) })}
            className="min-h-0 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
          >
            +{d} d
          </button>
        ))}
        {deadline && (
          <button
            type="button"
            onClick={() => onChange({ startDate, deadline: undefined })}
            className="min-h-0 rounded-full px-2 py-1 text-[11px] text-slate-400 hover:text-rose-600"
          >
            Quitar plazo
          </button>
        )}
      </div>

      {info.state === "none" || !style ? (
        <p className="text-[11px] text-slate-400">
          Define una fecha máxima para ver el timeline y saber si vas a tiempo.
        </p>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
            <span className="font-semibold text-slate-700">
              Avance {progress}% · Tiempo usado {Math.round(info.timePct)}%
            </span>
            <span
              className={cn("rounded-full border px-2 py-0.5 font-semibold", style.badge)}
            >
              {info.state === "risk" ? `En riesgo · ${info.label}` : info.label}
            </span>
          </div>

          {/* Pista: relleno = avance real · marca oscura = hoy · puntos = pasos con fecha */}
          <div className="relative mt-10 h-3 rounded-full bg-slate-200/80">
            <div
              className={cn("absolute inset-y-0 left-0 rounded-full", style.bar)}
              style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
            />
            {milestones.map(({ a, ms }) => (
              <span
                key={a.id}
                title={`${fmt(ms)} · ${a.title}`}
                className={cn(
                  "absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow",
                  a.done ? "bg-emerald-400" : ms < today ? "bg-rose-400" : "bg-slate-400"
                )}
                style={{ left: `${pos(ms)}%` }}
              />
            ))}
            {!done && (
              <span
                className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded bg-slate-800"
                style={{ left: `${info.timePct}%` }}
              >
                <span className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold text-slate-700">
                  Hoy
                </span>
              </span>
            )}
          </div>
          <div className="flex justify-between text-[10px] text-slate-500">
            <span>{fmt(info.startMs)}</span>
            <span>{fmt(info.endMs)}</span>
          </div>

          {milestones.length > 0 && (
            <ul className="space-y-1 border-t border-slate-100 pt-2">
              {milestones.slice(0, 8).map(({ a, ms }) => (
                <li key={a.id} className="flex items-start gap-2 text-[11px]">
                  <span
                    className={cn(
                      "w-14 shrink-0 font-semibold tabular-nums",
                      a.done ? "text-emerald-600" : ms < today ? "text-rose-600" : "text-slate-500"
                    )}
                  >
                    {fmt(ms)}
                  </span>
                  <span
                    className={cn(
                      "min-w-0 break-words text-slate-700",
                      a.done && "text-slate-400 line-through"
                    )}
                  >
                    {a.title}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
