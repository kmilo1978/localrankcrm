"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Activity,
  Bot,
  Facebook,
  Globe,
  Instagram,
  Linkedin,
  Mail,
  MessageSquare,
  Phone,
  ShieldCheck,
  Star,
  TrendingUp,
} from "lucide-react";
import { loadFromStorage } from "@/lib/local-storage";
import {
  computeSlaStatus,
  getCsatStats,
  loadAuditLogs,
  loadSlaPolicies,
  normalizeConversation,
  type AuditEntry,
  type SupportConversation,
} from "@/lib/support-store";

type ChannelStat = {
  id: string;
  name: string;
  icon: typeof MessageSquare;
  color: string;
  bgColor: string;
  conversations: number;
  unread: number;
  openCount: number;
  resolvedCount: number;
  connected: boolean;
  account: string;
};

const CHANNEL_DEFS: { id: string; name: string; icon: typeof MessageSquare; color: string; bgColor: string }[] = [
  { id: "whatsapp", name: "WhatsApp (Principal)", icon: Phone, color: "text-green-700", bgColor: "bg-green-50 dark:bg-green-950/50" },
  { id: "whatsapp2", name: "WhatsApp (Línea 2)", icon: Phone, color: "text-green-700", bgColor: "bg-green-100 dark:bg-green-950/60" },
  { id: "whatsapp3", name: "WhatsApp (Línea 3)", icon: Phone, color: "text-emerald-700", bgColor: "bg-emerald-50 dark:bg-emerald-950/50" },
  { id: "webchat", name: "Live Chat Web", icon: Globe, color: "text-blue-700", bgColor: "bg-blue-50 dark:bg-blue-950/50" },
  { id: "lety", name: "Lety.ai (Agentes IA)", icon: Bot, color: "text-violet-700", bgColor: "bg-violet-50 dark:bg-violet-950/50" },
  { id: "email", name: "Email", icon: Mail, color: "text-blue-700", bgColor: "bg-blue-50 dark:bg-blue-950/50" },
  { id: "instagram", name: "Instagram", icon: Instagram, color: "text-pink-700", bgColor: "bg-pink-50 dark:bg-pink-950/50" },
  { id: "facebook", name: "Facebook", icon: Facebook, color: "text-indigo-700", bgColor: "bg-indigo-50 dark:bg-indigo-950/50" },
  { id: "linkedin", name: "LinkedIn", icon: Linkedin, color: "text-sky-700", bgColor: "bg-sky-50 dark:bg-sky-950/50" },
  { id: "x", name: "X (Twitter)", icon: MessageSquare, color: "text-foreground", bgColor: "bg-muted" },
  { id: "telegram", name: "Telegram", icon: MessageSquare, color: "text-cyan-700", bgColor: "bg-cyan-50 dark:bg-cyan-950/50" },
];

export default function OmnichannelPage() {
  const [channels, setChannels] = useState<ChannelStat[]>([]);
  const [activity, setActivity] = useState<AuditEntry[]>([]);
  const [slaSummary, setSlaSummary] = useState({ breached: 0, atRisk: 0, met: 0 });
  const [csat, setCsat] = useState({ total: 0, average: 0, pctSatisfied: 0 });
  const [statusCounts, setStatusCounts] = useState({ open: 0, pending: 0, snoozed: 0, resolved: 0 });

  useEffect(() => {
    const stored = loadFromStorage<{ id: string; type: string; connected: boolean; account: string }[]>("inbox_channels", []);
    const convos = loadFromStorage<SupportConversation[]>("inbox_conversations", []).map(normalizeConversation);
    const policies = loadSlaPolicies();

    const stats: ChannelStat[] = CHANNEL_DEFS.map((def) => {
      const conn = stored.find((s) => s.type === def.id);
      const list = convos.filter((c) => c.channel === def.id);
      return {
        ...def,
        conversations: list.length,
        unread: list.reduce((sum, c) => sum + (c.unread || 0), 0),
        openCount: list.filter((c) => c.status !== "resolved").length,
        resolvedCount: list.filter((c) => c.status === "resolved").length,
        connected: conn?.connected || list.length > 0,
        account: conn?.account || (list.length > 0 ? "Con conversaciones activas" : ""),
      };
    });
    setChannels(stats);

    let breached = 0;
    let atRisk = 0;
    let met = 0;
    convos.forEach((c) => {
      const r = computeSlaStatus(c, policies);
      if (r.state === "breached") breached += 1;
      else if (r.state === "at_risk") atRisk += 1;
      else if (r.state === "met" || r.state === "ok") met += 1;
    });
    setSlaSummary({ breached, atRisk, met });

    const csatStats = getCsatStats(convos);
    setCsat({ total: csatStats.total, average: csatStats.average, pctSatisfied: csatStats.pctSatisfied });

    setStatusCounts({
      open: convos.filter((c) => c.status === "open").length,
      pending: convos.filter((c) => c.status === "pending").length,
      snoozed: convos.filter((c) => c.status === "snoozed").length,
      resolved: convos.filter((c) => c.status === "resolved").length,
    });

    setActivity(loadAuditLogs().slice(0, 8));
  }, []);

  const totalConvos = channels.reduce((s, c) => s + c.conversations, 0);
  const totalUnread = channels.reduce((s, c) => s + c.unread, 0);
  const activeCount = channels.filter((c) => c.connected).length;

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 pb-24">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Activity className="h-6 w-6 text-brand" />Resumen por Canal
            </h1>
            <p className="text-sm text-muted-foreground">
              Métricas reales calculadas desde tu Bandeja Unificada, políticas SLA y encuestas CSAT.
            </p>
          </div>
          <Link
            href="/preview/inbox"
            className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover"
          >
            Abrir Bandeja Unificada
          </Link>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border bg-card p-4">
            <p className="text-sm text-muted-foreground">Canales con actividad</p>
            <p className="mt-1 text-3xl font-bold">
              {activeCount}<span className="text-lg text-muted-foreground">/{channels.length}</span>
            </p>
          </div>
          <div className="rounded-lg border bg-card p-4">
            <p className="text-sm text-muted-foreground">Conversaciones totales</p>
            <p className="mt-1 text-3xl font-bold">{totalConvos}</p>
            <p className="mt-1 text-xs text-muted-foreground">{totalUnread} sin leer</p>
          </div>
          <div className="rounded-lg border bg-card p-4">
            <p className="text-sm text-muted-foreground flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-brand" />Estado SLA
            </p>
            <p className="mt-1 text-3xl font-bold">{slaSummary.met}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {slaSummary.atRisk} en riesgo · {slaSummary.breached} vencidas
            </p>
          </div>
          <div className="rounded-lg border bg-card p-4">
            <p className="text-sm text-muted-foreground flex items-center gap-1.5">
              <Star className="h-4 w-4 text-amber-500" />CSAT promedio
            </p>
            <p className="mt-1 text-3xl font-bold">
              {csat.total > 0 ? `${csat.average}/5` : "Sin datos"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {csat.total > 0 ? `${csat.pctSatisfied}% satisfechos (${csat.total})` : "Aún no hay calificaciones"}
            </p>
          </div>
        </div>

        {/* Estado de conversaciones */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border bg-card p-3 text-center">
            <p className="text-xl font-bold text-emerald-700">{statusCounts.open}</p>
            <p className="text-xs text-muted-foreground">Abiertas</p>
          </div>
          <div className="rounded-lg border bg-card p-3 text-center">
            <p className="text-xl font-bold text-amber-700">{statusCounts.pending}</p>
            <p className="text-xs text-muted-foreground">Pendientes</p>
          </div>
          <div className="rounded-lg border bg-card p-3 text-center">
            <p className="text-xl font-bold text-sky-700">{statusCounts.snoozed}</p>
            <p className="text-xs text-muted-foreground">Pospuestas</p>
          </div>
          <div className="rounded-lg border bg-card p-3 text-center">
            <p className="text-xl font-bold text-foreground">{statusCounts.resolved}</p>
            <p className="text-xs text-muted-foreground">Resueltas</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Channels grid */}
          <div className="lg:col-span-2">
            <h2 className="mb-3 font-semibold">Canales</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {channels.map((ch) => {
                const Icon = ch.icon;
                return (
                  <div key={ch.id} className={`rounded-lg border p-4 ${ch.connected ? "bg-card" : "bg-muted/40 opacity-75"}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${ch.bgColor}`}>
                          <Icon className={`h-4 w-4 ${ch.color}`} />
                        </div>
                        <div>
                          <p className="text-sm font-medium">{ch.name}</p>
                          <p className="text-xs text-muted-foreground">{ch.account || "Sin conectar"}</p>
                        </div>
                      </div>
                      <span className={`h-2.5 w-2.5 rounded-full ${ch.connected ? "bg-emerald-500" : "bg-muted-foreground/40"}`} />
                    </div>
                    {ch.conversations > 0 && (
                      <div className="mt-3 grid grid-cols-3 gap-2 border-t pt-2 text-center">
                        <div>
                          <p className="text-lg font-bold">{ch.openCount}</p>
                          <p className="text-[11px] text-muted-foreground">Activas</p>
                        </div>
                        <div>
                          <p className="text-lg font-bold text-brand">{ch.unread}</p>
                          <p className="text-[11px] text-muted-foreground">Sin leer</p>
                        </div>
                        <div>
                          <p className="text-lg font-bold">{ch.resolvedCount}</p>
                          <p className="text-[11px] text-muted-foreground">Resueltas</p>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Real Activity feed */}
          <div>
            <h2 className="mb-3 font-semibold flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-brand" />Actividad reciente
            </h2>
            <div className="rounded-lg border bg-card p-4">
              {activity.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  Sin eventos aún. Las acciones de la bandeja, macros y SLA aparecerán aquí.
                </p>
              ) : (
                <div className="space-y-3">
                  {activity.map((a) => (
                    <div key={a.id} className="border-b last:border-b-0 pb-2 last:pb-0">
                      <p className="text-xs font-medium">{a.action}</p>
                      <p className="text-xs text-muted-foreground truncate">{a.detail}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{a.time} · {a.user}</p>
                    </div>
                  ))}
                </div>
              )}
              <Link href="/preview/audit" className="mt-4 block text-center text-xs text-brand hover:underline">
                Ver auditoría completa
              </Link>
            </div>

            {totalConvos > 0 && (
              <div className="mt-4 rounded-lg border bg-card p-4">
                <h3 className="text-sm font-medium mb-3">Distribución por canal</h3>
                <div className="space-y-2">
                  {channels
                    .filter((c) => c.conversations > 0)
                    .sort((a, b) => b.conversations - a.conversations)
                    .map((ch) => {
                      const pct = Math.round((ch.conversations / totalConvos) * 100);
                      return (
                        <div key={ch.id} className="flex items-center gap-2">
                          <span className="w-24 text-xs truncate">{ch.name.split("(")[0]}</span>
                          <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                            <div className="h-2 rounded-full bg-brand" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="w-9 text-right text-xs text-muted-foreground">{pct}%</span>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
