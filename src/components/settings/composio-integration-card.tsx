"use client";

import { useEffect, useState } from "react";
import {
  Check,
  ExternalLink,
  Key,
  Link2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { loadFromStorage, saveToStorage } from "@/lib/local-storage";
import {
  composioHeaders,
  getSavedComposioKey,
  loadSyncMeta,
  runComposioSync,
  saveComposioKey,
} from "@/lib/composio-client";

const COMPOSIO_CATALOG: CatalogApp[] = [
  { slug: "gmail", name: "Gmail", category: "Correo" },
  { slug: "googlecalendar", name: "Google Calendar", category: "Agenda" },
  { slug: "googlesheets", name: "Google Sheets", category: "Hojas" },
  { slug: "googledrive", name: "Google Drive", category: "Archivos" },
  { slug: "slack", name: "Slack", category: "Equipo" },
  { slug: "notion", name: "Notion", category: "Notas" },
  { slug: "hubspot", name: "HubSpot", category: "CRM" },
  { slug: "instagram", name: "Instagram", category: "Redes" },
  { slug: "linkedin", name: "LinkedIn", category: "Redes" },
  { slug: "whatsapp", name: "WhatsApp", category: "Mensajería" },
  { slug: "calendly", name: "Calendly", category: "Agenda" },
  { slug: "trello", name: "Trello", category: "Tareas" },
];

const SELECTED_APPS_KEY = "composio_selected_apps";
const CUSTOM_APPS_KEY = "composio_custom_apps";

type CatalogApp = { slug: string; name: string; category: string; custom?: boolean };

type ConnectedAccount = { id: string; toolkit: string; status: string; email?: string };
type AuthConfig = { id: string; name: string; toolkit: string };
type McpTool = { name: string; description: string };

type ComposioStatus = {
  ok: boolean;
  sdkInstalled: boolean;
  envConfigured: boolean;
  connected: boolean;
  mode?: "mcp" | "api_v3" | "none";
  mcpUrl?: string;
  serverName?: string;
  mcpTools?: McpTool[];
  userId?: string;
  accounts?: ConnectedAccount[];
  authConfigs?: AuthConfig[];
  message?: string;
  error?: string;
};

export function ComposioIntegrationCard() {
  const [status, setStatus] = useState<ComposioStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState("");
  const [syncInfo, setSyncInfo] = useState<ReturnType<typeof loadSyncMeta>>({});
  const [selectedApps, setSelectedApps] = useState<string[]>([]);
  const [customApps, setCustomApps] = useState<CatalogApp[]>([]);
  const [customAppInput, setCustomAppInput] = useState("");

  useEffect(() => {
    setSelectedApps(loadFromStorage<string[]>(SELECTED_APPS_KEY, ["gmail", "googlecalendar", "googlesheets"]));
    setCustomApps(loadFromStorage<CatalogApp[]>(CUSTOM_APPS_KEY, []));
    setSavedKey(getSavedComposioKey());
    void loadStatus();
    // Al volver de la pestaña de autorización de Google/Composio, refrescar el estado solo
    const onFocus = () => void loadStatus(true);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  function addCustomApp() {
    const raw = customAppInput.trim();
    if (!raw) return;
    const slug = raw.toLowerCase().replace(/[^a-z0-9]+/g, "");
    if (!slug) return;
    const existsInAll =
      COMPOSIO_CATALOG.some((a) => a.slug === slug) || customApps.some((a) => a.slug === slug);
    if (!existsInAll) {
      const nextCustom = [...customApps, { slug, name: raw, category: "Personalizada", custom: true }];
      setCustomApps(nextCustom);
      saveToStorage(CUSTOM_APPS_KEY, nextCustom);
    }
    if (!selectedApps.includes(slug)) {
      const nextSel = [...selectedApps, slug];
      setSelectedApps(nextSel);
      saveToStorage(SELECTED_APPS_KEY, nextSel);
    }
    setCustomAppInput("");
  }

  function removeCustomApp(slug: string) {
    const nextCustom = customApps.filter((a) => a.slug !== slug);
    setCustomApps(nextCustom);
    saveToStorage(CUSTOM_APPS_KEY, nextCustom);
    const nextSel = selectedApps.filter((s) => s !== slug);
    setSelectedApps(nextSel);
    saveToStorage(SELECTED_APPS_KEY, nextSel);
  }

  function toggleApp(slug: string) {
    setSelectedApps((prev) => {
      const next = prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug];
      saveToStorage(SELECTED_APPS_KEY, next);
      return next;
    });
  }

  async function loadStatus(silent = false) {
    if (!silent) setLoading(true);
    if (!silent) setErrorMsg("");
    try {
      const slugs = [
        ...new Set([
          ...loadFromStorage<string[]>(SELECTED_APPS_KEY, ["gmail", "googlecalendar", "googlesheets"]),
          ...loadFromStorage<CatalogApp[]>(CUSTOM_APPS_KEY, []).map((a) => a.slug),
        ]),
      ];
      const res = await fetch(`/api/composio/status?toolkits=${encodeURIComponent(slugs.join(","))}`, {
        cache: "no-store",
        headers: composioHeaders(),
      });
      const data = (await res.json()) as ComposioStatus;
      setStatus(data);
      if (!data.ok && data.error) setErrorMsg(data.error);
      else if (data.ok && getSavedComposioKey() && (data.accounts || []).some((a) => a.status === "ACTIVE")) {
        // Ya hay Gmail/Calendar conectados: traer correos y reuniones a la app
        void runComposioSync().then(() => setSyncInfo(loadSyncMeta()));
      }
      setSyncInfo(loadSyncMeta());
    } catch {
      if (!silent) setErrorMsg("No se pudo consultar el estado de Composio en el servidor.");
    } finally {
      if (!silent) setLoading(false);
    }
  }

  async function validateKey() {
    if (!apiKeyInput.trim()) return;
    setLoading(true);
    setErrorMsg("");
    setNotice("");
    try {
      const res = await fetch("/api/composio/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: apiKeyInput.trim() }),
      });
      const data = (await res.json()) as ComposioStatus;
      setStatus(data);
      if (data.ok && data.connected) {
        const key = apiKeyInput.trim();
        saveComposioKey(key);
        setSavedKey(key);
        setApiKeyInput("");
        setNotice("Clave validada y guardada en tu cuenta. Ya no tendrás que volver a pegarla; Gmail y Calendar se sincronizan solos.");
        void loadStatus(true).then(() => runComposioSync({ force: true })).then(() => setSyncInfo(loadSyncMeta()));
      } else {
        setErrorMsg(data.error || "No se pudo validar la clave en Composio.");
      }
    } catch {
      setErrorMsg("Error de red al validar la clave de Composio.");
    } finally {
      setLoading(false);
    }
  }

  async function startOAuth(target: { authConfigId?: string; toolkit?: string }) {
    const key = target.authConfigId || target.toolkit || "";
    setWorkingId(key);
    setErrorMsg("");
    setNotice("");
    // Abrir la pestaña ya (dentro del clic) para que el navegador/móvil no bloquee el popup.
    const popup = window.open("about:blank", "_blank");
    try {
      const res = await fetch("/api/composio/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...composioHeaders() },
        body: JSON.stringify({
          ...(target.authConfigId ? { authConfigId: target.authConfigId } : {}),
          ...(target.toolkit ? { toolkit: target.toolkit } : {}),
        }),
      });
      const data = (await res.json()) as { ok: boolean; redirectUrl?: string; error?: string };
      if (!data.ok || !data.redirectUrl) {
        popup?.close();
        setErrorMsg(data.error || "No se pudo iniciar la conexión OAuth.");
        return;
      }
      if (popup && !popup.closed) {
        popup.location.href = data.redirectUrl;
        setNotice("Se abrió la ventana de autorización. Al terminar, vuelve aquí y pulsa Actualizar.");
      } else {
        // Popup bloqueado: seguir en la misma pestaña (Composio regresa a esta página al terminar).
        window.location.href = data.redirectUrl;
      }
    } catch {
      popup?.close();
      setErrorMsg("Error al iniciar OAuth con Composio.");
    } finally {
      setWorkingId(null);
    }
  }

  async function disconnectAccount(accountId: string, toolkit: string) {
    setWorkingId(accountId);
    setErrorMsg("");
    try {
      const res = await fetch("/api/composio/connect", {
        method: "DELETE",
        headers: { "Content-Type": "application/json", ...composioHeaders() },
        body: JSON.stringify({ accountId, toolkit }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        setErrorMsg(data.error || "No se pudo desconectar la cuenta.");
        return;
      }
      setNotice("Cuenta desconectada correctamente.");
      await loadStatus();
    } catch {
      setErrorMsg("Error al desconectar la cuenta en Composio.");
    } finally {
      setWorkingId(null);
    }
  }

  const accounts = status?.accounts || [];
  const authConfigs = status?.authConfigs || [];
  const mcpTools = status?.mcpTools || [];

  return (
    <div className="rounded-lg border border-indigo-200 bg-card overflow-hidden">
      <div className="px-5 py-4 bg-muted/50 border-b flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-700 text-white font-bold text-sm">
            C
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-semibold">Composio.dev (OAuth real para 250+ apps)</h4>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                API v3 lista
              </span>
              {status?.connected && (
                <span className="flex items-center gap-1 rounded-full bg-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                  <Check className="h-3 w-3" />Conectado
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Conecta Gmail, Google Calendar, Sheets, Drive, Slack, HubSpot y más con OAuth real desde tu servidor.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => void loadStatus()}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Actualizar
          </button>
          <a
            href="https://app.composio.dev/settings"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-xs text-brand hover:underline"
          >
            <ExternalLink className="h-3 w-3" />Obtener clave
          </a>
        </div>
      </div>

      <div className="p-5 space-y-4">
        {/* Estado real del servidor */}
        <div className="grid grid-cols-1 gap-2 xl:grid-cols-3 text-xs">
          <div className="rounded border bg-muted/30 p-3">
            <p className="text-muted-foreground">Conector backend</p>
            <p className="mt-1 font-semibold text-emerald-700">
              {status?.mode === "mcp" ? "MCP Connect listo" : "MCP y API v3 listos"}
            </p>
          </div>
          <div className="rounded border bg-muted/30 p-3">
            <p className="text-muted-foreground">API key de Composio</p>
            <p className={`mt-1 font-semibold ${savedKey || status?.envConfigured ? "text-emerald-700" : "text-amber-700"}`}>
              {savedKey ? `Guardada (…${savedKey.slice(-4)})` : status?.envConfigured ? "En el servidor (.env)" : "Pendiente"}
            </p>
          </div>
          <div className="rounded border bg-muted/30 p-3">
            <p className="text-muted-foreground">Cuentas vinculadas</p>
            <p className="mt-1 font-semibold text-foreground">{accounts.length}</p>
          </div>
        </div>

        {/* Validador real de API key */}
        <div className="rounded-lg border bg-muted/20 p-4 space-y-2">
          <label className="text-xs font-medium flex items-center gap-1.5">
            <Key className="h-3.5 w-3.5 text-muted-foreground" />
            Probar API key de Composio en vivo
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              type={showKey ? "text" : "password"}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="ck_xxxxxxxxxxxxxxxx (MCP) o ak_xxxxxxxxxxxxxxxx (API v3)"
              className="flex-1 min-w-[200px] rounded-md border bg-background px-3 py-2 text-xs font-mono focus:border-brand focus:outline-none"
            />
            <button onClick={() => setShowKey(!showKey)} className="rounded-md border px-3 py-2 text-xs hover:bg-muted">
              {showKey ? "Ocultar" : "Ver"}
            </button>
            <button
              onClick={() => void validateKey()}
              disabled={loading || !apiKeyInput.trim()}
              className="rounded-md bg-indigo-700 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
            >
              Validar con Composio
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Esta prueba llama directamente al servidor real de Composio. Para guardarla de forma permanente agrega <code>COMPOSIO_API_KEY</code> en tu archivo <code>.env</code> y reinicia el servidor.
          </p>
        </div>

        {(syncInfo.gmailAt || syncInfo.calendarAt || syncInfo.gmailError || syncInfo.calendarError) && (
          <div className="rounded border bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
            <p>
              📧 Gmail → Bandeja:{" "}
              {syncInfo.gmailAt ? `sincronizado ${new Date(syncInfo.gmailAt).toLocaleString("es")}` : "sin sincronizar"}
              {syncInfo.gmailError ? ` · error: ${syncInfo.gmailError}` : ""}
            </p>
            <p>
              📅 Calendar → Calendario y avisos:{" "}
              {syncInfo.calendarAt ? `sincronizado ${new Date(syncInfo.calendarAt).toLocaleString("es")}` : "sin sincronizar"}
              {syncInfo.calendarError ? ` · error: ${syncInfo.calendarError}` : ""}
            </p>
          </div>
        )}

        {notice && (
          <div className="rounded border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
            {notice}
          </div>
        )}
        {errorMsg && (
          <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-900 break-words">
            {errorMsg}
          </div>
        )}

        {/* Selector de conexiones deseadas */}
        <div className="rounded-lg border bg-muted/20 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h5 className="text-xs font-semibold uppercase tracking-wide text-foreground">
                Elegir qué conexiones quieres activar ({selectedApps.length})
              </h5>
              <p className="text-[11px] text-muted-foreground">
                Marca las apps que quieres usar con Composio. Esta selección se guarda y sincroniza entre tu PC y celular.
              </p>
            </div>
            <a
              href="https://app.composio.dev/apps"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border bg-background px-2.5 py-1.5 text-[11px] font-medium text-brand hover:bg-muted"
            >
              <ExternalLink className="h-3 w-3" /> Administrar en Composio
            </a>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {[...COMPOSIO_CATALOG, ...customApps].map((app) => {
              const checked = selectedApps.includes(app.slug);
              const isConnected =
                accounts.some(
                  (a) => a.toolkit.toLowerCase() === app.slug && a.status.toUpperCase() === "ACTIVE"
                );
              const matchingCfg = authConfigs.find((c) => c.toolkit.toLowerCase() === app.slug);
              const canConnect = status?.connected && status.mode !== "none";
              return (
                <div
                  key={app.slug}
                  onClick={() => toggleApp(app.slug)}
                  className={`cursor-pointer rounded-lg border p-2.5 text-xs transition-colors ${
                    checked
                      ? "border-indigo-400 bg-indigo-50/70"
                      : "border-border bg-background hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{app.name}</p>
                      <p className="text-[10px] text-muted-foreground">{app.category}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => undefined}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-indigo-700"
                      aria-label={`Seleccionar ${app.name}`}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-1">
                    {isConnected ? (
                      <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">
                        Conectada
                      </span>
                    ) : (
                      <span className="text-[10px] text-muted-foreground">
                        {checked ? "Seleccionada" : "Inactiva"}
                      </span>
                    )}
                    {app.custom && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeCustomApp(app.slug);
                        }}
                        className="rounded px-1 text-[10px] text-red-600 hover:bg-red-50"
                        title="Quitar app personalizada"
                      >
                        ✕
                      </button>
                    )}
                    {canConnect && !isConnected && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void startOAuth(
                            matchingCfg ? { authConfigId: matchingCfg.id } : { toolkit: app.slug }
                          );
                        }}
                        disabled={workingId === (matchingCfg?.id || app.slug)}
                        className="ml-auto rounded bg-indigo-700 px-2 py-1 text-[10px] font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
                      >
                        {workingId === (matchingCfg?.id || app.slug) ? "Abriendo…" : "Conectar"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            <input
              value={customAppInput}
              onChange={(e) => setCustomAppInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomApp();
                }
              }}
              placeholder="Agregar otra app (ej: Stripe, Airtable, Shopify, Zoom, Discord...)"
              className="min-w-[220px] flex-1 rounded-md border bg-background px-3 py-1.5 text-xs focus:border-brand focus:outline-none"
            />
            <button
              type="button"
              onClick={addCustomApp}
              disabled={!customAppInput.trim()}
              className="rounded-md bg-indigo-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
            >
              + Agregar otra app
            </button>
          </div>
        </div>

        {/* Herramientas MCP reales detectadas en Composio Connect */}
        {mcpTools.length > 0 && (
          <div className="space-y-2">
            <h5 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Herramientas MCP activas en tu cuenta ({mcpTools.length})
            </h5>
            <div className="grid max-h-60 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
              {mcpTools.map((tool) => (
                <div key={tool.name} className="rounded border bg-background p-2.5 text-xs">
                  <p className="truncate font-mono font-semibold text-foreground">{tool.name}</p>
                  {tool.description && (
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                      {tool.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Cuentas reales conectadas */}
        {accounts.length > 0 && (
          <div className="space-y-2">
            <h5 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Cuentas OAuth activas ({accounts.length})
            </h5>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {accounts.map((acc) => (
                <div key={acc.id} className="flex items-center justify-between gap-2 rounded border bg-background p-3 text-xs">
                  <div>
                    <p className="font-semibold capitalize">{acc.toolkit}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {acc.status === "ACTIVE" ? "Activa" : `Estado: ${acc.status}`}
                      {acc.email ? ` · ${acc.email}` : ""}
                    </p>
                  </div>
                  <button
                    onClick={() => void disconnectAccount(acc.id, acc.toolkit)}
                    disabled={workingId === acc.id}
                    className="rounded border border-red-200 p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-50"
                    title="Desconectar cuenta"
                    aria-label={`Desconectar ${acc.toolkit}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Auth Configs reales disponibles para conectar */}
        {authConfigs.length > 0 && (
          <div className="space-y-2">
            <h5 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Apps listas para conectar con OAuth ({authConfigs.length})
            </h5>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {authConfigs.map((cfg) => (
                <div key={cfg.id} className="flex items-center justify-between gap-2 rounded border bg-background p-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{cfg.name}</p>
                    <p className="text-[11px] text-muted-foreground capitalize">{cfg.toolkit}</p>
                  </div>
                  <button
                    onClick={() => void startOAuth({ authConfigId: cfg.id })}
                    disabled={workingId === cfg.id}
                    className="flex shrink-0 items-center gap-1 rounded bg-indigo-700 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
                  >
                    <Link2 className="h-3 w-3" />Conectar
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {status?.connected && status.mode !== "mcp" && authConfigs.length === 0 && (
          <p className="text-xs text-muted-foreground">
            Conexión verificada con Composio. Ahora crea una configuración de autenticación (por ejemplo Gmail o Google Calendar) en{" "}
            <a href="https://app.composio.dev/apps" target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
              app.composio.dev/apps
            </a>{" "}
            y pulsa <strong>Actualizar</strong> para vincularla aquí.
          </p>
        )}
      </div>
    </div>
  );
}
