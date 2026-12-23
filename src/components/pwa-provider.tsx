"use client";

import { useEffect, useState } from "react";
import { Download, RefreshCw, Smartphone, X } from "lucide-react";
import { exportLocalBackupFile, reportClientError } from "@/lib/client-error-report";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let cachedPrompt: BeforeInstallPromptEvent | null = null;

function isRunningStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches;
}

function detectPlatform(): "android" | "desktop" {
  if (typeof navigator === "undefined") return "desktop";
  return /android/i.test(navigator.userAgent) ? "android" : "desktop";
}

/**
 * Registra el Service Worker de la PWA y escucha el evento nativo de instalación
 * (Android Chrome/Edge y navegadores de escritorio compatibles).
 */
export function PwaProvider() {
  const [updateRegistration, setUpdateRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [recoveryNeeded, setRecoveryNeeded] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let registration: ServiceWorkerRegistration | null = null;
    let disposed = false;
    const build = process.env.NEXT_PUBLIC_DEPLOYMENT_VERSION || "local";
    const hadController = "serviceWorker" in navigator && Boolean(navigator.serviceWorker.controller);
    const reloadKey = `localrank_sw_reloaded_${build}`;
    const checkForUpdates = () => { void registration?.update().catch(() => undefined); };
    const onControllerChange = () => {
      if (!hadController) return;
      try {
        if (sessionStorage.getItem(reloadKey) === "1") return;
        sessionStorage.setItem(reloadKey, "1");
      } catch {}
      window.location.reload();
    };

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
      const scriptUrl = `/sw.js?v=${encodeURIComponent(build)}`;
      void navigator.serviceWorker.register(scriptUrl, { updateViaCache: "none" }).then((result) => {
        if (disposed) return;
        registration = result;
        if (result.waiting && navigator.serviceWorker.controller) setUpdateRegistration(result);
        result.addEventListener("updatefound", () => {
          const installing = result.installing;
          installing?.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller && result.waiting) setUpdateRegistration(result);
          });
        });
        checkForUpdates();
      }).catch(() => undefined);
    }

    const chunkKey = `localrank_chunk_retry_${build}`;
    const isChunkFailure = (value: unknown) => {
      const text = value instanceof Error ? `${value.name} ${value.message}` : String(value || "");
      return /ChunkLoadError|Loading chunk .* failed|Failed to fetch dynamically imported module|Importing a module script failed|CSS_CHUNK_LOAD_FAILED/i.test(text);
    };
    const recoverChunk = (value: unknown) => {
      if (!isChunkFailure(value)) return;
      reportClientError(value, "chunk-loader");
      try {
        if (sessionStorage.getItem(chunkKey) === "1") { setRecoveryNeeded(true); return; }
        sessionStorage.setItem(chunkKey, "1");
      } catch {
        setRecoveryNeeded(true);
        return;
      }
      void registration?.update().catch(() => undefined).finally(() => window.location.reload());
      if (!registration) window.location.reload();
    };
    const onRuntimeError = (event: ErrorEvent) => {
      reportClientError(event.error || event.message, "window");
      recoverChunk(event.error || event.message);
    };
    const onRejected = (event: PromiseRejectionEvent) => {
      reportClientError(event.reason, "promise");
      recoverChunk(event.reason);
    };
    window.addEventListener("error", onRuntimeError);
    window.addEventListener("unhandledrejection", onRejected);
    window.addEventListener("focus", checkForUpdates);
    document.addEventListener("visibilitychange", checkForUpdates);
    const interval = window.setInterval(checkForUpdates, 5 * 60 * 1000);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      cachedPrompt = e as BeforeInstallPromptEvent;
      window.dispatchEvent(new Event("localrank-pwa-ready"));
    };

    const onInstalled = () => {
      cachedPrompt = null;
      window.dispatchEvent(new Event("localrank-pwa-installed"));
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      disposed = true;
      window.clearInterval(interval);
      window.removeEventListener("error", onRuntimeError);
      window.removeEventListener("unhandledrejection", onRejected);
      window.removeEventListener("focus", checkForUpdates);
      document.removeEventListener("visibilitychange", checkForUpdates);
      if ("serviceWorker" in navigator) navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  return updateRegistration || recoveryNeeded ? <div role="status" className="fixed inset-x-3 bottom-20 z-[120] mx-auto flex max-w-xl flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-white p-3 text-xs text-slate-800 md:bottom-4">
    <span className="font-medium">{recoveryNeeded ? "No se pudo cargar un recurso de la aplicación." : "Hay una actualización de LocalRank CRM."}</span>
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={exportLocalBackupFile} className="rounded-lg border px-2.5 py-1.5">Exportar respaldo</button>
      <button type="button" onClick={() => {
        try { sessionStorage.setItem(`localrank_chunk_retry_${process.env.NEXT_PUBLIC_DEPLOYMENT_VERSION || "local"}`, "1"); } catch {}
        updateRegistration?.waiting?.postMessage({ type: "LOCALRANK_SKIP_WAITING" });
        void updateRegistration?.update().catch(() => undefined).finally(() => window.location.reload());
        if (!updateRegistration) window.location.reload();
      }} className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-2.5 py-1.5 font-semibold text-white"><RefreshCw className="h-3.5 w-3.5" />{recoveryNeeded ? "Actualizar y reintentar" : "Actualizar ahora"}</button>
      {recoveryNeeded && <button type="button" onClick={() => window.location.reload()} className="rounded-lg border px-2.5 py-1.5">Reintentar</button>}
      {updateRegistration && <button type="button" onClick={() => setUpdateRegistration(null)} aria-label="Cerrar aviso" className="rounded p-1"><X className="h-3.5 w-3.5" /></button>}
    </div>
  </div> : null;
}

/**
 * Botón "Instalar aplicación" con detección automática de Android y Escritorio.
 * Se oculta automáticamente cuando el CRM ya corre en modo standalone.
 */
export function PwaInstallButton({
  className = "",
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const [standalone, setStandalone] = useState(true);
  const [canPrompt, setCanPrompt] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [platform, setPlatform] = useState<"android" | "desktop">("desktop");

  useEffect(() => {
    setStandalone(isRunningStandalone());
    setCanPrompt(Boolean(cachedPrompt));
    setPlatform(detectPlatform());

    const syncReady = () => setCanPrompt(Boolean(cachedPrompt));
    const syncInstalled = () => setStandalone(true);
    window.addEventListener("localrank-pwa-ready", syncReady);
    window.addEventListener("localrank-pwa-installed", syncInstalled);
    return () => {
      window.removeEventListener("localrank-pwa-ready", syncReady);
      window.removeEventListener("localrank-pwa-installed", syncInstalled);
    };
  }, []);

  useEffect(() => {
    if (!showHelp) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowHelp(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showHelp]);

  if (standalone) return null;

  async function handleInstall() {
    if (cachedPrompt) {
      await cachedPrompt.prompt();
      const choice = await cachedPrompt.userChoice;
      if (choice.outcome === "accepted") {
        cachedPrompt = null;
        setCanPrompt(false);
        setStandalone(true);
      }
      return;
    }
    setShowHelp(true);
  }

  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={() => void handleInstall()}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white transition-colors"
          title={canPrompt ? "Instalar aplicación" : "Cómo instalar la app"}
          aria-label="Instalar aplicación"
        >
          <Download className="h-4 w-4" strokeWidth={1.8} />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleInstall()}
          className={
            className ||
            "flex w-full items-center gap-[10px] rounded-lg px-3 py-2 text-xs font-medium text-white bg-white/10 hover:bg-white/20 transition-colors"
          }
        >
          <Download className="h-[15px] w-[15px] shrink-0" strokeWidth={1.7} />
          <span className="truncate">
          {canPrompt ? "Instalar aplicación" : "Instalar app"}
        </span>
      </button>
      )}

      {showHelp && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4"
          onClick={() => setShowHelp(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border bg-card p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <img src="/icons/icon-192.png" alt="LocalRank CRM" className="h-10 w-10 rounded-lg" />
                <div>
                  <h3 className="text-sm font-bold text-foreground">Instalar LocalRank CRM</h3>
                  <p className="text-xs text-muted-foreground">
                    {platform === "android" ? "Instrucciones para Android" : "Instrucciones para Escritorio"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowHelp(false)}
                aria-label="Cerrar instrucciones"
                className="rounded p-1 text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {platform === "android" ? (
              <ol className="space-y-2.5 text-xs text-foreground">
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[10px] font-bold text-brand">1</span>
                  <span>Abre este CRM en <strong>Google Chrome</strong> o <strong>Edge</strong> (con HTTPS en producción).</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[10px] font-bold text-brand">2</span>
                  <span>Toca el menú de los <strong>3 puntos (⋮)</strong> en la esquina superior derecha.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[10px] font-bold text-brand">3</span>
                  <span>Elige <strong>&quot;Instalar aplicación&quot;</strong> o <strong>&quot;Añadir a pantalla de inicio&quot;</strong>.</span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-xs text-foreground">
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[10px] font-bold text-brand">1</span>
                  <span>Abre el CRM en <strong>Chrome</strong> o <strong>Edge</strong> (en HTTPS o <code>localhost</code>).</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[10px] font-bold text-brand">2</span>
                  <span>Pulsa el ícono de <strong>instalar</strong> en el lado derecho de la barra de direcciones.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[10px] font-bold text-brand">3</span>
                  <span>Confirma en <strong>&quot;Instalar&quot;</strong> para abrir el CRM en su propia ventana sin barra del navegador.</span>
                </li>
              </ol>
            )}

            <div className="flex items-center gap-2 rounded-lg bg-muted/60 p-2.5 text-[11px] text-muted-foreground">
              <Smartphone className="h-4 w-4 shrink-0 text-brand" />
              <span>Una vez instalada se abrirá en pantalla completa con tu logo y colores.</span>
            </div>

            <button
              onClick={() => setShowHelp(false)}
              className="w-full rounded-lg bg-brand py-2 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
}
