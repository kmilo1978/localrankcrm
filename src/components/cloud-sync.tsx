"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Cloud, CloudOff, RefreshCw } from "lucide-react";

const SYNC_META_KEY = "localrank_cloud_synced_at";
const EXCLUDED_KEYS = new Set([
  "ally-supports-cache",
  SYNC_META_KEY,
  "localrank_save_session",
  "localrank_session_saved_at",
]);

type SyncState = "idle" | "syncing" | "synced" | "offline" | "auth";

function collectLocalPayload(): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || EXCLUDED_KEYS.has(key)) continue;
    if (
      key.startsWith("localrank_") ||
      key === "module_blur_config" ||
      key === "extension_leads" ||
      key === "pipeline_leads"
    ) {
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      try {
        data[key] = JSON.parse(raw);
      } catch {
        data[key] = raw;
      }
    }
  }
  return data;
}

function applyRemotePayload(payload: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(payload)) {
    if (EXCLUDED_KEYS.has(key)) continue;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Si projects_v3 tiene adjuntos pesados y supera 5MB en móvil, guardar sin los blobs
      if (key.includes("projects_v3") && Array.isArray(value)) {
        try {
          const slim = value.map((proj) => {
            if (!proj || typeof proj !== "object") return proj;
            const p = proj as Record<string, unknown>;
            if (!Array.isArray(p.files)) return p;
            return {
              ...p,
              files: p.files.map((f) => {
                if (!f || typeof f !== "object") return f;
                const fileObj = f as Record<string, unknown>;
                return { ...fileObj, dataUrl: "", data: "", content: "" };
              }),
            };
          });
          localStorage.setItem(key, JSON.stringify(slim));
        } catch {
          // Omitir solo esta clave si el navegador no tiene espacio
        }
      }
    }
  }
}

export function CloudSyncStatus({ compact = false }: { compact?: boolean } = {}) {
  const [state, setState] = useState<SyncState>("idle");
  const [label, setLabel] = useState("Nube: Conectando...");
  const [hasRemoteUpdate, setHasRemoteUpdate] = useState(false);
  const applyingRemoteRef = useRef(false);
  const pushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pullIfNewer = useCallback(async (force = false) => {
    setState("syncing");
    setLabel("Sincronizando...");
    try {
      const metaRes = await fetch("/api/sync?metaOnly=1", { cache: "no-store" });
      if (metaRes.status === 401) {
        setState("auth");
        setLabel("Nube: Requiere sesión");
        return false;
      }
      if (!metaRes.ok) {
        setState("offline");
        setLabel("Nube: Sin conexión");
        return false;
      }
      const meta = (await metaRes.json()) as { ok: boolean; exists: boolean; updatedAt: string | null };
      const localTs = localStorage.getItem(SYNC_META_KEY) || "";

      if (meta.exists && meta.updatedAt && (force || !localTs || meta.updatedAt !== localTs)) {
        const fullRes = await fetch("/api/sync", { cache: "no-store" });
        if (!fullRes.ok) {
          setState("offline");
          setLabel("Nube: Error al leer");
          return false;
        }
        const full = (await fullRes.json()) as {
          ok: boolean;
          updatedAt: string | null;
          payload?: Record<string, unknown> | null;
        };
        if (full.payload && typeof full.payload === "object") {
          applyingRemoteRef.current = true;
          applyRemotePayload(full.payload);
          if (full.updatedAt) localStorage.setItem(SYNC_META_KEY, full.updatedAt);
          window.dispatchEvent(new CustomEvent("localrank-storage", { detail: { key: "__cloud_sync__" } }));
          applyingRemoteRef.current = false;
          setState("synced");
          setLabel("Nube: Sincronizado");
          // Si llegó la primera copia completa desde otro dispositivo o el usuario forzó, recargar para hidratar todas las vistas
          if (!localTs || force) {
            setHasRemoteUpdate(false);
            window.location.reload();
          } else {
            setHasRemoteUpdate(true);
            setLabel("Nube: Cambios nuevos");
          }
          return true;
        }
      }

      setState("synced");
      setLabel("Nube: Sincronizado");
      return false;
    } catch {
      setState("offline");
      setLabel("Nube: Sin conexión");
      return false;
    }
  }, []);

  const pushToCloud = useCallback(async () => {
    if (applyingRemoteRef.current) return;
    const payload = collectLocalPayload();
    if (Object.keys(payload).length === 0) return;
    setState("syncing");
    setLabel("Guardando en nube...");
    try {
      const isMobile = /android|mobile/i.test(navigator.userAgent);
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payload,
          updatedBy: isMobile ? "mobile" : "desktop",
        }),
      });
      if (res.status === 401) {
        setState("auth");
        setLabel("Nube: Requiere sesión");
        return;
      }
      if (!res.ok) {
        setState("offline");
        setLabel("Nube: Error al guardar");
        return;
      }
      const data = (await res.json()) as { ok: boolean; updatedAt?: string };
      if (data.updatedAt) {
        localStorage.setItem(SYNC_META_KEY, data.updatedAt);
      }
      setState("synced");
      setLabel("Nube: Sincronizado");
    } catch {
      setState("offline");
      setLabel("Nube: Sin conexión");
    }
  }, []);

  useEffect(() => {
    void pullIfNewer(false);

    const onLocalChange = (e: Event) => {
      const key = (e as CustomEvent<{ key?: string }>).detail?.key;
      if (applyingRemoteRef.current || key === "__cloud_sync__") return;
      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
      pushTimerRef.current = setTimeout(() => {
        void pushToCloud();
      }, 2500);
    };

    window.addEventListener("localrank-storage", onLocalChange);

    // Revisar cada 15s (solo metaOnly, ~120 bytes) y al volver a la pestaña
    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible" && !applyingRemoteRef.current) {
        void pullIfNewer(false);
      }
    };
    const interval = setInterval(() => {
      if (document.visibilityState === "visible" && !applyingRemoteRef.current) {
        void pullIfNewer(false);
      }
    }, 15_000);

    document.addEventListener("visibilitychange", onFocusOrVisible);
    window.addEventListener("focus", onFocusOrVisible);

    return () => {
      window.removeEventListener("localrank-storage", onLocalChange);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
      window.removeEventListener("focus", onFocusOrVisible);
      clearInterval(interval);
      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
    };
  }, [pullIfNewer, pushToCloud]);

  const Icon = state === "offline" || state === "auth" ? CloudOff : state === "syncing" ? RefreshCw : Cloud;
  const handleSyncClick = () => {
    if (state === "auth") {
      const next = `${window.location.pathname}${window.location.search}`;
      window.location.assign(`/login?next=${encodeURIComponent(next)}`);
      return;
    }
    if (hasRemoteUpdate) {
      setHasRemoteUpdate(false);
      window.location.reload();
      return;
    }
    void pullIfNewer(true);
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={handleSyncClick}
        className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
          hasRemoteUpdate
            ? "bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-300/60"
            : "text-white/60 hover:bg-white/10 hover:text-white"
        }`}
        title={hasRemoteUpdate ? "Nube: Hay cambios nuevos. Clic para recargar." : `${label} (clic para sincronizar)`}
        aria-label={hasRemoteUpdate ? "Ver cambios nuevos de la nube" : label}
      >
        <Icon
          className={`h-4 w-4 ${
            state === "syncing"
              ? "animate-spin text-white"
              : state === "synced"
                ? "text-emerald-300"
                : "text-amber-300"
          }`}
          strokeWidth={1.8}
        />
        {hasRemoteUpdate && (
          <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-emerald-400" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
        onClick={handleSyncClick}
      className={`flex w-full items-center gap-[10px] rounded-lg px-3 py-1.5 text-[11px] font-medium transition-colors ${
        hasRemoteUpdate
          ? "bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
          : "text-white/80 hover:bg-white/10 hover:text-white"
      }`}
      title={state === "auth" ? "Inicia sesión para sincronizar tus dispositivos." : hasRemoteUpdate ? "Hay cambios nuevos de otro dispositivo. Clic para recargar." : "Sincronizar ahora con Supabase (PC y móvil)"}
    >
      <Icon className={`h-[14px] w-[14px] shrink-0 ${state === "syncing" ? "animate-spin" : state === "synced" ? "text-emerald-300" : "text-amber-300"}`} strokeWidth={1.7} />
      <span className="flex-1 text-left truncate">
        {hasRemoteUpdate ? "Nube: Ver cambios nuevos" : label}
      </span>
    </button>
  );
}
