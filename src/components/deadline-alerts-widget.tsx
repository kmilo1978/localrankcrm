"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlarmClock, ArrowRight, CalendarClock, ListChecks } from "lucide-react";
import { type AlertLevel, type DeadlineAlert, getDeadlineAlerts } from "@/lib/deadline-alerts";
import { loadDevelopments } from "@/lib/developments-store";
import { cn } from "@/lib/utils";

const LEVEL_STYLE: Record<AlertLevel, { row: string; dot: string; chip: string; label: string }> = {
  overdue: { row: "border-rose-200 bg-rose-50/70", dot: "bg-rose-500", chip: "bg-rose-100 text-rose-700", label: "Atrasado" },
  today: { row: "border-rose-200 bg-rose-50/70", dot: "bg-rose-500", chip: "bg-rose-100 text-rose-700", label: "Hoy" },
  soon: { row: "border-amber-200 bg-amber-50/70", dot: "bg-amber-500", chip: "bg-amber-100 text-amber-800", label: "Pronto" },
  upcoming: { row: "border-sky-200 bg-sky-50/60", dot: "bg-sky-500", chip: "bg-sky-100 text-sky-700", label: "Se acerca" },
};

const VISIBLE = 4;

function chipText(a: DeadlineAlert): string {
  if (a.daysLeft < 0) return `${-a.daysLeft} d atrás`;
  if (a.daysLeft === 0) return "Hoy";
  return `${a.daysLeft} d`;
}

/** Bloque del Dashboard: plazos de Desarrollos que se acercan o ya vencieron. Se oculta si no hay ninguno. */
export function DeadlineAlertsWidget() {
  const [alerts, setAlerts] = useState<DeadlineAlert[]>([]);
  const [mounted, setMounted] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const refresh = () => setAlerts(getDeadlineAlerts(loadDevelopments()));
    refresh();
    setMounted(true);
    const onChange = (e: Event) => {
      const key = (e as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || key === "developments_v1") refresh();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    // Revisa cada minuto: al cambiar el día los plazos se recalculan solos.
    const interval = window.setInterval(refresh, 60_000);
    window.addEventListener("localrank-storage", onChange);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("localrank-storage", onChange);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (!mounted || alerts.length === 0) return null;

  const urgent = alerts.filter((a) => a.level === "overdue" || a.level === "today").length;
  const shown = showAll ? alerts : alerts.slice(0, VISIBLE);

  return (
    <section
      aria-label="Alertas de plazos"
      className={cn(
        "min-w-0 overflow-hidden rounded-2xl border p-4 shadow-2xs",
        urgent > 0
          ? "border-rose-200 bg-gradient-to-br from-rose-50/70 via-white to-amber-50/40"
          : "border-amber-200 bg-gradient-to-br from-amber-50/60 via-white to-sky-50/40"
      )}
    >
      <div className="mb-3 flex items-start justify-between gap-2 md:items-center">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
              urgent > 0 ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700"
            )}
          >
            <AlarmClock className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-800">Alertas de plazos</h2>
            <p className="text-[11px] text-slate-500">
              {alerts.length} {alerts.length === 1 ? "plazo" : "plazos"} de Desarrollos
              {urgent > 0 ? ` · ${urgent} ${urgent === 1 ? "urgente" : "urgentes"}` : " que se acercan"}
            </p>
          </div>
        </div>
        <Link
          href="/developments"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <span className="hidden sm:inline">Ir a Desarrollos</span>
          <span className="sm:hidden">Ver</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <ul className="space-y-2">
        {shown.map((a) => {
          const s = LEVEL_STYLE[a.level];
          const Icon = a.kind === "step" ? ListChecks : CalendarClock;
          return (
            <li key={a.signature}>
              <Link
                href="/developments"
                className={cn("flex min-h-0 items-start gap-2.5 rounded-xl border px-3 py-2 hover:brightness-95", s.row)}
              >
                <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", s.dot)} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-xs font-semibold text-slate-800">{a.message}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Icon className="h-3 w-3" />
                      {a.kind === "step" ? "Paso del checklist" : "Fecha máxima"}
                    </span>
                    <span>Avance {a.progress}%</span>
                  </span>
                </span>
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold", s.chip)}>
                  {chipText(a)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      {alerts.length > VISIBLE && (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          className="mt-2 min-h-0 w-full rounded-lg py-1.5 text-center text-xs font-medium text-slate-500 hover:bg-white/70"
        >
          {showAll ? "Ver menos" : `Ver ${alerts.length - VISIBLE} más`}
        </button>
      )}
    </section>
  );
}
