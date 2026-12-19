"use client";

import { useEffect, useState } from "react";
import { Download, Smartphone, X } from "lucide-react";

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
  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Silencioso en entornos sin soporte SW
      });
    }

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
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  return null;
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
