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
  loadDevelopments,
  saveDevelopments,
} from "@/lib/developments-store";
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
    <section className="rounded-2xl border border-orange-200/80 bg-gradient-to-br from-orange-50/70 via-white to-amber-50/40 p-4 shadow-xs">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500 text-white">
            <Flame className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Radar de Foco</h2>
            <p className="text-[11px] text-slate-500">
              {pinned.length} desarrollo(s) activos en tu inicio · Termina antes de abrir otro frente
            </p>
          </div>
        </div>
        <Link
          href="/developments"
          className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-50"
        >
          <Layers className="h-3.5 w-3.5" />
          Ir a Desarrollos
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
        <div className="grid gap-3 md:grid-cols-3">
          {pinned.slice(0, 6).map((item) => {
            const progress = getDevelopmentProgress(item);
            const fresh = getFreshnessStatus(item);
            const nextAction = getNextAction(item);

            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold text-white",
                        SCALE_META[item.scale].bg
                      )}
                    >
                      {SCALE_META[item.scale].shortLabel}
                    </span>
                    <span className={cn("inline-flex items-center gap-1 text-[10px] font-medium", fresh.textClass)}>
                      <span className={cn("h-1.5 w-1.5 rounded-full", fresh.dotClass)} />
                      {fresh.label}
                    </span>
                  </div>

                  <div>
                    <Link
                      href="/developments"
                      className="text-sm font-bold text-slate-900 hover:text-orange-600"
                    >
                      {item.name}
                    </Link>
                    <p className="text-[11px] text-slate-500">
                      {item.category} · {KIND_META[item.kind].label}
                    </p>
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
                          progress >= 70 ? "bg-orange-500" : "bg-indigo-500"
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
                    className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
                    title="Marcar como hecho"
                  >
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-slate-300 bg-white">
                      <Check className="h-2.5 w-2.5 text-emerald-600 opacity-0 hover:opacity-100" />
                    </span>
                    <span className="truncate">{nextAction.title}</span>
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
    </section>
  );
}
