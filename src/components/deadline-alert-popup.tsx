"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlarmClock, ArrowRight, Volume2, VolumeX } from "lucide-react";
import { installAudioUnlock, playChime, vibrate } from "@/lib/alert-sound";
import { type AlertLevel, type DeadlineAlert, getDeadlineAlerts, getUnseenAlerts, markAlertsSeen } from "@/lib/deadline-alerts";
import { loadDevelopments } from "@/lib/developments-store";
import { cn } from "@/lib/utils";

const CHECK_EVERY_MS = 60_000;

const DOT: Record<AlertLevel, string> = {
  overdue: "bg-rose-500",
  today: "bg-rose-500",
  soon: "bg-amber-500",
  upcoming: "bg-sky-500",
};

/**
 * Aviso global (popup + sonido) cuando un plazo de Desarrollos entra en una etapa nueva:
 * a 7 días, 3 días, mañana, hoy y una vez por día mientras esté vencido. Cada etapa avisa una sola
 * vez; si hay varios plazos nuevos a la vez se agrupan en un único popup.
 */
export function DeadlineAlertPopup() {
  const [alerts, setAlerts] = useState<DeadlineAlert[] | null>(null);
  const [muted, setMuted] = useState(false);
  const openRef = useRef(false);
  openRef.current = alerts !== null;

  const check = useCallback(() => {
    if (openRef.current) return;
    const fresh = getUnseenAlerts(getDeadlineAlerts(loadDevelopments()));
    if (fresh.length > 0) {
      setMuted(false);
      setAlerts(fresh);
    }
  }, []);

  useEffect(() => {
    installAudioUnlock();
    // Pequeña espera para no taparse con el arranque de la app y con el popup de Recordatorios.
    const first = window.setTimeout(check, 2500);
    const interval = window.setInterval(check, CHECK_EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    const onChange = (e: Event) => {
      const key = (e as CustomEvent<{ key?: string }>).detail?.key;
      if (key === "developments_v1") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("localrank-storage", onChange);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("localrank-storage", onChange);
    };
  }, [check]);

  // Sonido una vez al abrir + notificación del sistema si la pestaña está en segundo plano.
  const openKey = alerts ? alerts.map((a) => a.signature).join("|") : "";
  useEffect(() => {
    if (!alerts || muted) return;
    if (playChime()) vibrate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openKey, muted]);

  useEffect(() => {
    if (!alerts) return;
    if (
      document.hidden &&
      typeof Notification !== "undefined" &&
      Notification.permission === "granted"
    ) {
      try {
        new Notification(alerts.length === 1 ? alerts[0]!.message : `${alerts.length} plazos de Desarrollos`, {
          body: alerts.slice(0, 3).map((a) => a.message).join("\n"),
          tag: "deadline-alerts",
        });
      } catch {
        // Algunos navegadores móviles no permiten el constructor.
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openKey]);

  useEffect(() => {
    if (!alerts) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [alerts]);

  if (!alerts) return null;

  const close = () => {
    markAlertsSeen(alerts.map((a) => a.signature));
    setAlerts(null);
  };
  const worst = alerts[0]!;
  const urgent = worst.level === "overdue" || worst.level === "today";
  const shown = alerts.slice(0, 5);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="deadline-popup-title"
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 md:items-center md:p-4"
    >
      <div
        className={cn(
          "relative w-full max-h-[92dvh] overflow-y-auto overscroll-contain bg-white text-center shadow-2xl",
          "rounded-t-3xl px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]",
          "md:max-w-sm md:rounded-2xl md:px-6 md:pt-6 md:pb-6"
        )}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-gray-300 md:hidden" aria-hidden />
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? "Activar sonido" : "Silenciar"}
          aria-pressed={muted}
          className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 md:top-4"
        >
          {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>

        <div
          className={cn(
            "mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full motion-safe:animate-pulse",
            urgent ? "bg-rose-100" : "bg-amber-100"
          )}
        >
          <AlarmClock className={cn("h-8 w-8", urgent ? "text-rose-600" : "text-amber-600")} />
        </div>

        <p className={cn("mb-1 text-[11px] font-semibold uppercase tracking-wide", urgent ? "text-rose-700" : "text-amber-700")}>
          Plazo de Desarrollos
        </p>
        <h2 id="deadline-popup-title" className="mb-3 break-words text-lg font-bold leading-snug text-gray-900">
          {alerts.length === 1 ? worst.message : `${alerts.length} plazos requieren tu atención`}
        </h2>

        {alerts.length > 1 && (
          <ul className="mb-3 space-y-1.5 text-left">
            {shown.map((a) => (
              <li key={a.signature} className="flex items-start gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-700">
                <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", DOT[a.level])} aria-hidden />
                <span className="min-w-0 break-words">{a.message}</span>
              </li>
            ))}
            {alerts.length > shown.length && (
              <li className="text-center text-[11px] text-gray-400">y {alerts.length - shown.length} más en el Dashboard</li>
            )}
          </ul>
        )}
        {alerts.length === 1 && (
          <p className="mb-3 text-xs text-gray-500">Avance actual: {worst.progress}%</p>
        )}

        <Link
          href="/developments"
          onClick={close}
          className="flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-hover"
        >
          Ver en Desarrollos
          <ArrowRight className="h-4 w-4" />
        </Link>
        <button
          type="button"
          autoFocus
          onClick={close}
          className="mt-2 min-h-11 w-full rounded-xl border py-2 text-xs font-medium hover:bg-gray-50"
        >
          Entendido
        </button>
        <p className="mt-3 text-[10px] text-gray-400">
          Te avisaré de nuevo cuando el plazo esté más cerca.
        </p>
      </div>
    </div>
  );
}
