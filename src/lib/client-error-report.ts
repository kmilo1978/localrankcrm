export type ClientErrorRecord = {
  id: string;
  at: string;
  module: string;
  errorType: string;
  appVersion: string;
  device: "android" | "ios" | "mobile" | "desktop";
};

const ERROR_LOG_KEY = "localrank_client_errors_v1";

function deviceClass(): ClientErrorRecord["device"] {
  if (typeof navigator === "undefined") return "desktop";
  const agent = navigator.userAgent;
  if (/android/i.test(agent)) return "android";
  if (/iphone|ipad|ipod/i.test(agent)) return "ios";
  return /mobile/i.test(agent) ? "mobile" : "desktop";
}

/** Saves only coarse, non-sensitive diagnostics locally; never records messages, URLs, or CRM data. */
export function reportClientError(error: unknown, module: string) {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(ERROR_LOG_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const previous = Array.isArray(parsed) ? parsed.filter((item): item is ClientErrorRecord => Boolean(item && typeof item === "object" && typeof (item as ClientErrorRecord).id === "string")) : [];
    const entry: ClientErrorRecord = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      at: new Date().toISOString(),
      module: module.slice(0, 40),
      errorType: error instanceof Error ? error.name.slice(0, 80) || "Error" : "UnknownError",
      appVersion: process.env.NEXT_PUBLIC_DEPLOYMENT_VERSION || "unknown",
      device: deviceClass(),
    };
    localStorage.setItem(ERROR_LOG_KEY, JSON.stringify([...previous.slice(-19), entry]));
  } catch {
    // Diagnostics must never block rendering or replace the original error.
  }
}

export function exportLocalBackupFile() {
  if (typeof window === "undefined") return;
  try {
    const data: Record<string, unknown> = {};
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key) continue;
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      try { data[key] = JSON.parse(raw) as unknown; } catch { data[key] = raw; }
    }
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), data }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `localrank-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  } catch {
    window.alert("No se pudo crear el respaldo. Tus datos no se modificaron.");
  }
}
