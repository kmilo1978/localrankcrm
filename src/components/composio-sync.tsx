"use client";

import { useEffect } from "react";
import { runComposioSync } from "@/lib/composio-client";

/**
 * Sincroniza Gmail (Bandeja) y Google Calendar (Calendario + avisos de reuniones) mientras la app
 * está abierta: al cargar, cada pocos minutos y al volver a la pestaña. No muestra nada en pantalla.
 */
export function ComposioSync() {
  useEffect(() => {
    const kick = () => {
      if (document.visibilityState === "visible") void runComposioSync();
    };
    const first = window.setTimeout(kick, 2500);
    const timer = window.setInterval(kick, 5 * 60_000);
    document.addEventListener("visibilitychange", kick);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", kick);
    };
  }, []);
  return null;
}
