"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  BellRing,
  CheckSquare,
  DollarSign,
  FileText,
  Flame,
  QrCode,
  RefreshCw,
  Tag,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { loadFromStorage } from "@/lib/local-storage";
import { DeadlineAlertsWidget } from "@/components/deadline-alerts-widget";
import { FocusRadarWidget } from "@/components/focus-radar-widget";
import { DailyCheckinWidget } from "@/components/daily-checkin-widget";
import { ProjectsDashboardWidget } from "@/components/projects-dashboard-widget";
import { MaddDashboardCard } from "@/components/madd-dashboard-card";

type Contact = {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  company?: string;
  archived?: boolean;
  tags?: string[];
  createdAt?: string;
};

type Stage = { id: string; name: string; kind: "open" | "won" | "lost" };

type Lead = {
  id: string;
  name?: string;
  company?: string;
  value?: string;
  stageId?: string;
  temperature?: "hot" | "warm" | "cold";
  source?: string;
  tags?: string[];
};

type Task = {
  id: string;
  title?: string;
  status?: string;
  done?: boolean;
  createdAt?: string;
};

type Note = { id: string; title?: string; createdAt?: string };
type Proposal = { id: string; title?: string; client?: string; status?: string; total?: string; createdAt?: string };
type QrItem = { id: string; scans?: number };
type NfcItem = { id: string; taps?: number };
type MeetingReminder = { id: string; meetingTitle?: string; meetingDate?: string; meetingTime?: string; status?: string };

const DEFAULT_STAGES: Stage[] = [
  { id: "s1", name: "Nuevo", kind: "open" },
  { id: "s2", name: "Contactado", kind: "open" },
  { id: "s3", name: "Propuesta", kind: "open" },
  { id: "s4", name: "Negociación", kind: "open" },
  { id: "s5", name: "Ganado", kind: "won" },
  { id: "s6", name: "Perdido", kind: "lost" },
];

function parseMoney(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^\d.,-]/g, "");
  if (!cleaned) return 0;
  // Handle formats like 1.800.000 or 85,000 or 1200.50
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let normalized = cleaned;
  if (lastComma > -1 && lastDot > -1) {
    normalized = lastComma > lastDot ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned.replace(/,/g, "");
  } else if (lastComma > -1) {
    const decimals = cleaned.length - lastComma - 1;
    normalized = decimals === 3 ? cleaned.replace(/,/g, "") : cleaned.replace(",", ".");
  } else if (lastDot > -1) {
    const decimals = cleaned.length - lastDot - 1;
    if (decimals === 3 && cleaned.split(".").length >= 2) {
      normalized = cleaned.replace(/\./g, "");
    }
  }
  const n = Number(normalized);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function formatCompactMoney(val: number): string {
  if (val === 0) return "$0";
  if (val >= 1_000_000_000) return `$${(val / 1_000_000_000).toFixed(1)}B`;
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `$${(val / 1_000).toFixed(1)}K`;
  return `$${Math.round(val).toLocaleString("es-CO")}`;
}

function DonutChart({
  segments,
  centerValue,
  centerLabel,
}: {
  segments: Array<{ label: string; value: number; color: string }>;
  centerValue: string;
  centerLabel: string;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const size = 160;
  const stroke = 20;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;
  return (
    <div className="relative flex items-center justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#e5e7eb" strokeWidth={stroke} />
        {total > 0 &&
          segments
            .filter((seg) => seg.value > 0)
            .map((seg) => {
              const frac = seg.value / total;
              const dash = frac * circumference;
              const offset = -cumulative * circumference;
              cumulative += frac;
              return (
                <circle
                  key={seg.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={stroke}
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={offset}
                  strokeLinecap="butt"
                />
              );
            })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-2xl font-bold leading-none">{centerValue}</span>
        <span className="mt-1 text-[11px] text-muted-foreground">{centerLabel}</span>
      </div>
    </div>
  );
}

function RadialGauge({ pct, label, sublabel, color }: { pct: number; label: string; sublabel: string; color: string }) {
  const safe = Math.max(0, Math.min(100, Math.round(pct)));
  const size = 96;
  const stroke = 9;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const dash = (safe / 100) * c;
  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative flex items-center justify-center">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e5e7eb" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeDasharray={`${dash} ${c - dash}`}
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute text-lg font-bold">{safe}%</span>
      </div>
      <p className="mt-2 text-xs font-semibold">{label}</p>
      <p className="text-[10px] text-muted-foreground">{sublabel}</p>
    </div>
  );
}

export default function DashboardPage() {
  const pathname = usePathname();
  const prefix = pathname.startsWith("/preview") ? "/preview" : "";

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [stages, setStages] = useState<Stage[]>(DEFAULT_STAGES);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [qrCodes, setQrCodes] = useState<QrItem[]>([]);
  const [nfcTags, setNfcTags] = useState<NfcItem[]>([]);
  const [reminders, setReminders] = useState<MeetingReminder[]>([]);
  const [lastUpdated, setLastUpdated] = useState("");

  function loadAll() {
    setContacts(loadFromStorage<Contact[]>("contacts", []));
    // El Pipeline guarda sus tratos en "pipeline_leads" (no en "leads"): de ahí salen
    // el banner superior, el embudo, la temperatura y las top oportunidades.
    setLeads(loadFromStorage<Lead[]>("pipeline_leads", []));
    const savedStages = loadFromStorage<Stage[]>("pipeline_stages", []);
    setStages(savedStages.length > 0 ? savedStages : DEFAULT_STAGES);
    setTasks(loadFromStorage<Task[]>("tasks", []));
    setNotes(loadFromStorage<Note[]>("notes", []));
    setProposals(loadFromStorage<Proposal[]>("proposals", []));
    setQrCodes(loadFromStorage<QrItem[]>("dynamic_qr_codes", []));
    setNfcTags(loadFromStorage<NfcItem[]>("nfc_tags", []));
    setReminders(loadFromStorage<MeetingReminder[]>("meeting_reminders", []));
    setLastUpdated(new Date().toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" }));
  }

  useEffect(() => {
    loadAll();
    const onStorage = () => loadAll();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const activeContacts = useMemo(() => contacts.filter((c) => !c.archived), [contacts]);

  const metrics = useMemo(() => {
    const stageKindMap = new Map(stages.map((s) => [s.id, s.kind]));
    let pipelineOpenValue = 0;
    let wonValue = 0;
    let openCount = 0;
    let wonCount = 0;

    for (const l of leads) {
      const val = parseMoney(l.value);
      const kind = stageKindMap.get(l.stageId || "") || "open";
      if (kind === "won") {
        wonValue += val;
        wonCount += 1;
      } else if (kind === "open") {
        pipelineOpenValue += val;
        openCount += 1;
      }
    }

    const completedTasks = tasks.filter((t) => t.done || t.status === "completed").length;
    const pendingTasks = Math.max(0, tasks.length - completedTasks);
    const taskCompletionPct = tasks.length > 0 ? (completedTasks / tasks.length) * 100 : 0;

    const withEmail = activeContacts.filter((c) => Boolean(c.email?.trim())).length;
    const withPhone = activeContacts.filter((c) => Boolean(c.phone?.trim())).length;
    const withCompany = activeContacts.filter((c) => Boolean(c.company?.trim())).length;
    const dataQualityPct =
      activeContacts.length > 0
        ? ((withEmail + withPhone + withCompany) / (activeContacts.length * 3)) * 100
        : 0;

    const qrScans = qrCodes.reduce((s, q) => s + (q.scans || 0), 0);
    const nfcTaps = nfcTags.reduce((s, n) => s + (n.taps || 0), 0);

    const upcomingReminders = reminders
      .filter((r) => r.status !== "sent" && r.meetingDate)
      .sort((a, b) => `${a.meetingDate} ${a.meetingTime || ""}`.localeCompare(`${b.meetingDate} ${b.meetingTime || ""}`));

    return {
      pipelineOpenValue,
      wonValue,
      openCount,
      wonCount,
      completedTasks,
      pendingTasks,
      taskCompletionPct,
      dataQualityPct,
      withEmail,
      withPhone,
      withCompany,
      networkingInteractions: qrScans + nfcTaps,
      qrScans,
      nfcTaps,
      upcomingReminders,
      conversionPct: leads.length > 0 ? (wonCount / leads.length) * 100 : 0,
    };
  }, [activeContacts, leads, stages, tasks, qrCodes, nfcTags, reminders]);

  // Funnel data per real stage
  const funnelData = useMemo(() => {
    const colors = ["#2563eb", "#4f46e5", "#7c3aed", "#9333ea", "#16a34a", "#dc2626"];
    const rows = stages.map((st, idx) => {
      const stLeads = leads.filter((l) => l.stageId === st.id);
      const value = stLeads.reduce((s, l) => s + parseMoney(l.value), 0);
      return {
        id: st.id,
        name: st.name,
        kind: st.kind,
        count: stLeads.length,
        value,
        color: st.kind === "won" ? "#16a34a" : st.kind === "lost" ? "#94a3b8" : colors[idx % colors.length]!,
      };
    });
    const maxCount = Math.max(1, ...rows.map((r) => r.count));
    return { rows, maxCount };
  }, [stages, leads]);

  // Temperature donut
  const temperatureSegments = useMemo(() => {
    const hot = leads.filter((l) => l.temperature === "hot").length;
    const warm = leads.filter((l) => l.temperature === "warm").length;
    const cold = leads.filter((l) => l.temperature === "cold").length;
    const none = Math.max(0, leads.length - hot - warm - cold);
    return [
      { label: "Calientes", value: hot, color: "#ef4444" },
      { label: "Tibios", value: warm, color: "#f59e0b" },
      { label: "Fríos", value: cold, color: "#3b82f6" },
      { label: "Sin definir", value: none, color: "#cbd5e1" },
    ];
  }, [leads]);

  // Top opportunities sorted by value
  const topOpportunities = useMemo(() => {
    const stageMap = new Map(stages.map((s) => [s.id, s.name]));
    return [...leads]
      .sort((a, b) => parseMoney(b.value) - parseMoney(a.value))
      .slice(0, 5)
      .map((l) => ({
        id: l.id,
        name: l.name || "Oportunidad",
        company: l.company || "",
        value: parseMoney(l.value) > 0 ? l.value || formatCompactMoney(parseMoney(l.value)) : "Sin monto",
        stage: stageMap.get(l.stageId || "") || "Pipeline",
        temp: l.temperature,
      }));
  }, [leads, stages]);

  // Last 7 days activity (contacts + notes + proposals + tasks)
  const weeklyActivity = useMemo(() => {
    const days: Array<{ key: string; label: string; count: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const label = d.toLocaleDateString("es-CO", { weekday: "short" }).replace(".", "");
      days.push({ key, label, count: 0 });
    }
    const tally = (dateStr?: string) => {
      if (!dateStr) return;
      const key = dateStr.slice(0, 10);
      const bucket = days.find((d) => d.key === key);
      if (bucket) bucket.count += 1;
    };
    activeContacts.forEach((c) => tally(c.createdAt));
    notes.forEach((n) => tally(n.createdAt));
    proposals.forEach((p) => tally(p.createdAt));
    tasks.forEach((t) => tally(t.createdAt));
    const max = Math.max(1, ...days.map((d) => d.count));
    return { days, max, total: days.reduce((s, d) => s + d.count, 0) };
  }, [activeContacts, notes, proposals, tasks]);

  // Top tags across contacts & leads
  const topTags = useMemo(() => {
    const map = new Map<string, number>();
    const add = (tags?: string[]) => {
      (tags || []).forEach((raw) => {
        const t = raw.trim();
        if (!t) return;
        map.set(t, (map.get(t) || 0) + 1);
      });
    };
    activeContacts.forEach((c) => add(c.tags));
    leads.forEach((l) => add(l.tags));
    const rows = [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const max = Math.max(1, ...rows.map((r) => r[1]));
    return { rows, max };
  }, [activeContacts, leads]);

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 bg-slate-50/60">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Hero Header */}
        <div className="rounded-2xl bg-gradient-to-r from-[#0f296b] via-[#1e3a8a] to-[#312e81] p-5 sm:p-6 text-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-blue-200">
                Panel ejecutivo en vivo · 100% datos reales
              </p>
              <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight">
                {formatCompactMoney(metrics.pipelineOpenValue)}{" "}
                <span className="text-base font-normal text-blue-200">en oportunidades abiertas</span>
              </h1>
              <p className="mt-1 text-xs text-blue-100/90">
                {activeContacts.length} contactos · {metrics.openCount} tratos activos · {metrics.wonCount} ganados ({formatCompactMoney(metrics.wonValue)})
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={loadAll}
                className="flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-xs font-medium text-white hover:bg-white/25 transition-colors"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Actualizar {lastUpdated && `(${lastUpdated})`}
              </button>
              <Link
                href={`${prefix}/pipeline`}
                className="flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-[#0f296b] hover:bg-blue-50 transition-colors"
              >
                Ver Pipeline
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Alertas de plazos de Desarrollos (solo aparece si hay alguno cerca o vencido) */}
        <DeadlineAlertsWidget />

        {/* Radar de Foco (TDAH / Desarrollos) */}
        <FocusRadarWidget />

        {/* Proyectos del módulo Proyectos fijados en el Dashboard */}
        <ProjectsDashboardWidget href={`${prefix}/projects`} />

        <MaddDashboardCard />

        {/* Enfoque diario + Récord del mes */}
        <DailyCheckinWidget />

        {/* KPI Grid */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
          <Link href={`${prefix}/pipeline`} className="rounded-xl border bg-white p-4 shadow-sm hover:border-brand transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-muted-foreground">Pipeline activo</span>
              <DollarSign className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-xl font-bold text-gray-900">{formatCompactMoney(metrics.pipelineOpenValue)}</p>
            <p className="text-[11px] text-muted-foreground">{metrics.openCount} tratos abiertos</p>
          </Link>

          <Link href={`${prefix}/contacts`} className="rounded-xl border bg-white p-4 shadow-sm hover:border-brand transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-muted-foreground">Contactos</span>
              <Users className="h-4 w-4 text-blue-600" />
            </div>
            <p className="mt-2 text-xl font-bold text-gray-900">{activeContacts.length}</p>
            <p className="text-[11px] text-muted-foreground">{metrics.withPhone} con teléfono</p>
          </Link>

          <Link href={`${prefix}/tasks`} className="rounded-xl border bg-white p-4 shadow-sm hover:border-brand transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-muted-foreground">Tareas</span>
              <CheckSquare className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-xl font-bold text-gray-900">{metrics.pendingTasks}</p>
            <p className="text-[11px] text-muted-foreground">{metrics.completedTasks} completadas</p>
          </Link>

          <Link href={`${prefix}/proposals`} className="rounded-xl border bg-white p-4 shadow-sm hover:border-brand transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-muted-foreground">Propuestas</span>
              <FileText className="h-4 w-4 text-purple-600" />
            </div>
            <p className="mt-2 text-xl font-bold text-gray-900">{proposals.length}</p>
            <p className="text-[11px] text-muted-foreground">en tu historial</p>
          </Link>

          <Link href={`${prefix}/networking`} className="rounded-xl border bg-white p-4 shadow-sm hover:border-brand transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-muted-foreground">QR &amp; NFC</span>
              <QrCode className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-2 text-xl font-bold text-gray-900">{metrics.networkingInteractions}</p>
            <p className="text-[11px] text-muted-foreground">{metrics.qrScans} QR · {metrics.nfcTaps} NFC</p>
          </Link>

          <Link href={`${prefix}/meeting-reminders`} className="rounded-xl border bg-white p-4 shadow-sm hover:border-brand transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-muted-foreground">Reuniones</span>
              <BellRing className="h-4 w-4 text-rose-600" />
            </div>
            <p className="mt-2 text-xl font-bold text-gray-900">{metrics.upcomingReminders.length}</p>
            <p className="text-[11px] text-muted-foreground">recordatorios activos</p>
          </Link>
        </div>

        {/* Main Charts Row */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Funnel Chart */}
          <div className="lg:col-span-2 rounded-xl border bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Target className="h-4 w-4 text-brand" />
                  Embudo del Pipeline por etapa
                </h2>
                <p className="text-xs text-muted-foreground">Distribución real de oportunidades y monto estimado</p>
              </div>
              <Link href={`${prefix}/pipeline`} className="text-xs font-medium text-brand hover:underline">
                Abrir Pipeline →
              </Link>
            </div>
            <div className="space-y-3">
              {funnelData.rows.map((row) => {
                const widthPct = Math.max(row.count > 0 ? 10 : 2, Math.round((row.count / funnelData.maxCount) * 100));
                return (
                  <div key={row.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-gray-800">{row.name}</span>
                      <span className="text-muted-foreground">
                        <strong className="text-gray-900">{row.count}</strong> {row.count === 1 ? "trato" : "tratos"}
                        {row.value > 0 && <span className="ml-2 font-semibold text-brand">{formatCompactMoney(row.value)}</span>}
                      </span>
                    </div>
                    <div className="h-6 w-full overflow-hidden rounded-lg bg-slate-100">
                      <div
                        className="h-full rounded-lg transition-all duration-500 flex items-center justify-end pr-2"
                        style={{ width: `${widthPct}%`, backgroundColor: row.color }}
                      >
                        {row.count > 0 && widthPct >= 14 && (
                          <span className="text-[10px] font-bold text-white">{row.count}</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Temperature Donut */}
          <div className="rounded-xl border bg-white p-5 shadow-sm flex flex-col">
            <div className="mb-3">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Flame className="h-4 w-4 text-red-500" />
                Temperatura de leads
              </h2>
              <p className="text-xs text-muted-foreground">Según tu clasificación en Pipeline</p>
            </div>
            <div className="flex-1 flex flex-col items-center justify-center gap-4">
              <DonutChart
                segments={temperatureSegments}
                centerValue={String(leads.length)}
                centerLabel="leads"
              />
              <div className="grid w-full grid-cols-2 gap-2 text-xs">
                {temperatureSegments.map((seg) => (
                  <div key={seg.label} className="flex items-center justify-between rounded-md bg-slate-50 px-2.5 py-1.5">
                    <span className="flex items-center gap-1.5 text-gray-700">
                      <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                      {seg.label}
                    </span>
                    <span className="font-bold">{seg.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Second Row: Weekly Activity + Health Gauges */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* 7-day bar chart */}
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-brand" />
                  Actividad de los últimos 7 días
                </h2>
                <p className="text-xs text-muted-foreground">
                  {weeklyActivity.total} registros creados (contactos, notas, tareas y propuestas)
                </p>
              </div>
            </div>
            <div className="flex h-40 items-end justify-between gap-2 pt-4">
              {weeklyActivity.days.map((d) => {
                const hPct = d.count > 0 ? Math.max(12, Math.round((d.count / weeklyActivity.max) * 100)) : 4;
                return (
                  <div key={d.key} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[11px] font-bold text-gray-700">{d.count > 0 ? d.count : ""}</span>
                    <div
                      className={`w-full max-w-[36px] rounded-t-lg transition-all duration-500 ${
                        d.count > 0 ? "bg-gradient-to-t from-blue-700 to-indigo-500" : "bg-slate-200"
                      }`}
                      style={{ height: `${hPct}%` }}
                      title={`${d.key}: ${d.count} registros`}
                    />
                    <span className="text-[10px] font-medium uppercase text-muted-foreground">{d.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Health Gauges */}
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="mb-4">
              <h2 className="text-sm font-bold">Salud comercial de tu CRM</h2>
              <p className="text-xs text-muted-foreground">Indicadores reales calculados en tiempo real</p>
            </div>
            <div className="grid grid-cols-3 gap-3 pt-2">
              <RadialGauge
                pct={metrics.taskCompletionPct}
                label="Tareas al día"
                sublabel={`${metrics.completedTasks}/${tasks.length || 0} listas`}
                color="#16a34a"
              />
              <RadialGauge
                pct={metrics.dataQualityPct}
                label="Calidad datos"
                sublabel="email, tel y empresa"
                color="#2563eb"
              />
              <RadialGauge
                pct={metrics.conversionPct}
                label="Cierre ganado"
                sublabel={`${metrics.wonCount}/${leads.length || 0} tratos`}
                color="#7c3aed"
              />
            </div>
          </div>
        </div>

        {/* Bottom Row: Top Opportunities + Tags + Upcoming Meetings */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Top Opportunities */}
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold">Top oportunidades</h3>
              <Link href={`${prefix}/pipeline`} className="text-xs text-brand hover:underline">Ver todas</Link>
            </div>
            {topOpportunities.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">Aún no tienes oportunidades en Pipeline.</p>
            ) : (
              <div className="space-y-2.5">
                {topOpportunities.map((opp) => (
                  <div key={opp.id} className="rounded-lg border p-3 hover:bg-slate-50 transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold">{opp.name}</span>
                      <span className="shrink-0 text-xs font-bold text-brand">{opp.value}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="truncate">{opp.company || opp.stage}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium">{opp.stage}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top Tags */}
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Tag className="h-4 w-4 text-brand" />
                Etiquetas principales
              </h3>
              <Link href={`${prefix}/contacts`} className="text-xs text-brand hover:underline">Contactos</Link>
            </div>
            {topTags.rows.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">Clasifica contactos con etiquetas para ver tu segmentación aquí.</p>
            ) : (
              <div className="space-y-2.5">
                {topTags.rows.map(([tag, count]) => (
                  <div key={tag} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="truncate font-medium">{tag}</span>
                      <span className="font-bold text-brand">{count}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-brand to-indigo-500"
                        style={{ width: `${Math.max(10, Math.round((count / topTags.max) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Upcoming Meeting Reminders */}
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <BellRing className="h-4 w-4 text-amber-500" />
                Próximas reuniones
              </h3>
              <Link href={`${prefix}/meeting-reminders`} className="text-xs text-brand hover:underline">Gestionar</Link>
            </div>
            {metrics.upcomingReminders.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">No tienes recordatorios pendientes.</p>
            ) : (
              <div className="space-y-2.5">
                {metrics.upcomingReminders.slice(0, 5).map((r) => (
                  <div key={r.id} className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                    <p className="text-xs font-semibold text-gray-900 truncate">{r.meetingTitle || "Reunión"}</p>
                    <p className="mt-0.5 text-[11px] text-amber-900">
                      {r.meetingDate} {r.meetingTime ? `· ${r.meetingTime}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
