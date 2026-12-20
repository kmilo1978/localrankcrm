"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Flame, Layers } from "lucide-react";
import {
  type DevelopmentItem,
  KIND_META,
  SCALE_META,
  getDevelopmentProgress,
  getFreshnessStatus,
  getNextAction,
  getPriorityScore,
  getTimelineInfo,
  loadDevelopments,
  saveDevelopments,
} from "@/lib/developments-store";
import { DeadlineBadge } from "@/components/developments/development-timeline";
import { cn } from "@/lib/utils";

export function FocusRadarWidget() {
  const [items, setItems] = useState<DevelopmentItem[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setItems(loadDevelopments());
    setMounted(true);

    const onStorage = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.key === "developments_v1") {
        setItems(loadDevelopments());
      }
    };
    window.addEventListener("localrank-storage", onStorage);
    return () => window.removeEventListener("localrank-storage", onStorage);
  }, []);

  if (!mounted) return null;

  const pinned = items
    .filter((i) => i.showOnDashboard && i.scale !== "done")
    .sort((a, b) => {
      if (a.scale === "focus" && b.scale !== "focus") return -1;
      if (b.scale === "focus" && a.scale !== "focus") return 1;
      return getPriorityScore(b) - getPriorityScore(a);
    });

  const totalFocusMinutes = items.reduce((sum, i) => sum + (i.focusMinutesSpent || 0), 0);
  const categoryMap = new Map<string, number>();
  items.forEach((i) => {
    const cat = i.category || "Sin categoría";
    categoryMap.set(cat, (categoryMap.get(cat) || 0) + 1);
  });
  const categoryRows = Array.from(categoryMap.entries()).sort((a, b) => b[1] - a[1]);
  const maxCatCount = Math.max(1, ...categoryRows.map((r) => r[1]));

  const timeRows = [...items]
    .filter((i) => (i.focusMinutesSpent || 0) > 0)
    .sort((a, b) => (b.focusMinutesSpent || 0) - (a.focusMinutesSpent || 0))
    .slice(0, 4);
  const maxTime = Math.max(15, ...timeRows.map((i) => i.focusMinutesSpent || 0));

  const handleQuickCheck = (item: DevelopmentItem, actionId: string) => {
    const now = new Date().toISOString();
    const next = items.map((i) =>
      i.id === item.id
        ? {
            ...i,
            lastTouchedAt: now,
            updatedAt: now,
            actions: i.actions.map((a) =>
              a.id === actionId ? { ...a, done: true, doneAt: now } : a
            ),
          }
        : i
    );
    setItems(next);
    saveDevelopments(next);
  };

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-orange-100 bg-gradient-to-br from-orange-50/50 via-white to-sky-50/40 p-4 shadow-2xs">
      <div className="mb-3 flex items-start justify-between gap-2 md:items-center">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-700">
            <Flame className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-800">Radar de Foco</h2>
            <p className="text-[11px] text-slate-500">
              {pinned.length} activo(s)
              <span className="hidden sm:inline"> en tu inicio</span> · Termina antes de abrir otro frente
            </p>
          </div>
        </div>
        <Link
          href="/developments"
          aria-label="Ir a Desarrollos"
          className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border border-orange-200/70 bg-white px-2.5 py-1.5 text-xs font-medium text-orange-700 hover:bg-orange-50"
        >
          <Layers className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Ir a Desarrollos</span>
          <span className="sm:hidden">Ver</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {pinned.length === 0 ? (
        <div className="rounded-xl border border-dashed border-orange-200 bg-white/80 p-4 text-center text-xs text-slate-600">
          No tienes desarrollos encendidos en el Dashboard. Ve a{" "}
          <Link href="/developments" className="font-semibold text-orange-600 underline">
            Desarrollos
          </Link>{" "}
          y activa el switch <strong>«En Dashboard»</strong> en tus prioridades.
        </div>
      ) : (
        // Móvil: carrusel horizontal deslizable (una tarjeta y se asoma la siguiente).
        // Desde md: cuadrícula de 3 columnas como antes.
        <div className="-mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-3 px-3 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 md:pb-0">
          {pinned.slice(0, 6).map((item) => {
            const progress = getDevelopmentProgress(item);
            const fresh = getFreshnessStatus(item);
            const nextAction = getNextAction(item);
            const timeline = getTimelineInfo({
              startDate: item.startDate,
              deadline: item.deadline,
              createdAt: item.createdAt,
              progress,
              done: item.scale === "done",
            });

            return (
              <div
                key={item.id}
                className={cn(
                  "flex min-w-0 shrink-0 snap-start flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs md:w-auto",
                  pinned.length > 1 ? "w-[85%]" : "w-full"
                )}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        SCALE_META[item.scale].bg
                      )}
                    >
                      {SCALE_META[item.scale].shortLabel}
                    </span>
                    <span className={cn("inline-flex shrink-0 items-center gap-1 text-[10px] font-medium", fresh.textClass)}>
                      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", fresh.dotClass)} />
                      {fresh.label}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <Link
                      href="/developments"
                      className="block min-h-0 truncate text-sm font-bold text-slate-900 hover:text-orange-600"
                    >
                      {item.name}
                    </Link>
                    <p className="truncate text-[11px] text-slate-500">
                      {item.category} · {KIND_META[item.kind].label}
                    </p>
                    {timeline.state !== "none" && (
                      <div className="mt-1">
                        <DeadlineBadge info={timeline} />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold">
                      <span className="text-slate-500">Avance</span>
                      <span className="text-slate-900">{progress}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          progress >= 70 ? "bg-orange-300" : "bg-indigo-300"
                        )}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                </div>

                {nextAction ? (
                  <button
                    type="button"
                    onClick={() => handleQuickCheck(item, nextAction.id)}
                    className="mt-3 flex w-full min-w-0 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
                    title="Marcar como hecho"
                  >
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-slate-300 bg-white">
                      <Check className="h-2.5 w-2.5 text-emerald-600 opacity-0 hover:opacity-100" />
                    </span>
                    <span className="min-w-0 truncate">{nextAction.title}</span>
                  </button>
                ) : (
                  <p className="mt-3 truncate text-[11px] text-slate-400">
                    {item.whereILeftOff || "Agrega una acción en Desarrollos"}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Pastel Charts: Categorías & Tiempo de trabajo */}
      {items.length > 0 && (
        <div className="mt-4 grid gap-3 border-t border-orange-100 pt-3 md:grid-cols-2">
          <div className="rounded-xl border border-slate-100 bg-white/80 p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Desarrollos por categoría</span>
              <span className="text-[11px] text-slate-400">{items.length} total</span>
            </div>
            <div className="space-y-1.5">
              {categoryRows.slice(0, 4).map(([cat, count]) => (
                <div key={cat} className="space-y-0.5">
                  <div className="flex justify-between gap-2 text-[11px]">
                    <span className="min-w-0 truncate text-slate-600">{cat}</span>
                    <span className="shrink-0 font-semibold text-slate-800">{count}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-sky-200"
                      style={{ width: `${Math.max(10, Math.round((count / maxCatCount) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-white/80 p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Tiempo de trabajo enfocado</span>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                ⏱ {totalFocusMinutes} min
              </span>
            </div>
            {timeRows.length === 0 ? (
              <p className="py-3 text-center text-[11px] text-slate-400">
                Aún no registras minutos. Usa el botón <strong>⏱ 15m</strong> en Desarrollos.
              </p>
            ) : (
              <div className="space-y-1.5">
                {timeRows.map((it) => {
                  const mins = it.focusMinutesSpent || 0;
                  return (
                    <div key={it.id} className="space-y-0.5">
                      <div className="flex justify-between gap-2 text-[11px]">
                        <span className="min-w-0 truncate text-slate-600">{it.name}</span>
                        <span className="shrink-0 font-semibold text-emerald-700">{mins} min</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-200"
                          style={{ width: `${Math.max(10, Math.round((mins / maxTime) * 100))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
