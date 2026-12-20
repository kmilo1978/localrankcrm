import { type DevelopmentItem, getDevelopmentProgress, parseDay, toDayString } from "@/lib/developments-store";
import { loadFromStorage, saveToStorage } from "@/lib/local-storage";

/** Desde cuántos días antes empiezan a mostrarse los avisos en el Dashboard. */
export const ALERT_WINDOW_DAYS = 7;

export type AlertLevel = "overdue" | "today" | "soon" | "upcoming";

export interface DeadlineAlert {
  /** Identifica "este plazo en esta etapa": al cambiar de etapa (7d → 3d → 1d → hoy) vuelve a avisar. */
  signature: string;
  devId: string;
  devName: string;
  kind: "project" | "step";
  stepTitle?: string;
  dueDate: string;
  daysLeft: number;
  level: AlertLevel;
  message: string;
  progress: number;
}

const DAY_MS = 86_400_000;
const SEEN_KEY = "deadline_alerts_seen";

export function levelFor(daysLeft: number): AlertLevel | null {
  if (daysLeft < 0) return "overdue";
  if (daysLeft === 0) return "today";
  if (daysLeft <= 3) return "soon";
  if (daysLeft <= ALERT_WINDOW_DAYS) return "upcoming";
  return null;
}

/** Etapa de aviso: cambia cuando el plazo cruza 7 → 3 → 1 → hoy, y cada día mientras esté vencido. */
function stageFor(daysLeft: number, todayKey: string): string {
  if (daysLeft < 0) return `overdue-${todayKey}`;
  if (daysLeft === 0) return "today";
  if (daysLeft === 1) return "d1";
  if (daysLeft <= 3) return "d3";
  return "d7";
}

function whenText(daysLeft: number): string {
  if (daysLeft < 0) return `está atrasado ${-daysLeft} ${-daysLeft === 1 ? "día" : "días"}`;
  if (daysLeft === 0) return "vence HOY";
  if (daysLeft === 1) return "vence mañana";
  return `vence en ${daysLeft} días`;
}

/**
 * Plazos que se acercan o ya vencieron: la fecha máxima de cada desarrollo activo y la fecha
 * límite de cada paso pendiente de su checklist. Ordenados del más urgente al menos urgente.
 */
export function getDeadlineAlerts(items: DevelopmentItem[], now: Date = new Date()): DeadlineAlert[] {
  const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const todayKey = toDayString(todayMs);
  const out: DeadlineAlert[] = [];

  for (const item of items) {
    if (item.scale === "done") continue;
    const progress = getDevelopmentProgress(item);

    const push = (kind: "project" | "step", dueDate: string, stepId?: string, stepTitle?: string) => {
      const dueMs = parseDay(dueDate);
      if (dueMs === null) return;
      const daysLeft = Math.round((dueMs - todayMs) / DAY_MS);
      const level = levelFor(daysLeft);
      if (!level) return;
      const subject = kind === "project" ? `«${item.name}»` : `Paso «${stepTitle}» de «${item.name}»`;
      out.push({
        signature: `${item.id}:${kind === "project" ? "project" : stepId}:${dueDate}:${stageFor(daysLeft, todayKey)}`,
        devId: item.id,
        devName: item.name,
        kind,
        stepTitle,
        dueDate,
        daysLeft,
        level,
        message: `${subject} ${whenText(daysLeft)}`,
        progress,
      });
    };

    if (item.deadline) push("project", item.deadline);
    for (const a of item.actions) {
      if (!a.done && a.dueDate) push("step", a.dueDate, a.id, a.title);
    }
  }

  return out.sort((a, b) => a.daysLeft - b.daysLeft || (a.kind === "project" ? -1 : 1) - (b.kind === "project" ? -1 : 1));
}

/** Avisos que ya se mostraron en popup (para no repetirlos en cada revisión). */
export function loadSeenAlerts(): Record<string, string> {
  return loadFromStorage<Record<string, string>>(SEEN_KEY, {});
}

export function markAlertsSeen(signatures: string[]): void {
  const seen = loadSeenAlerts();
  const stamp = new Date().toISOString();
  for (const s of signatures) seen[s] = stamp;
  // Evita que crezca sin límite: conserva solo los 300 más recientes.
  const entries = Object.entries(seen).sort((a, b) => b[1].localeCompare(a[1])).slice(0, 300);
  saveToStorage(SEEN_KEY, Object.fromEntries(entries));
}

export function getUnseenAlerts(alerts: DeadlineAlert[]): DeadlineAlert[] {
  const seen = loadSeenAlerts();
  return alerts.filter((a) => !seen[a.signature]);
}
