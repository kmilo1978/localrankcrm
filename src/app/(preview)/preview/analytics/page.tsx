"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  DollarSign,
  Download,
  QrCode,
  RefreshCw,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { loadFromStorage } from "@/lib/local-storage";
import { exportToCSV } from "@/lib/email-tools";

type Stage = { id: string; name: string; kind: "open" | "won" | "lost" };
type Lead = {
  id: string;
  name?: string;
  company?: string;
  value?: string;
  stageId?: string;
  source?: string;
  assignee?: string;
  temperature?: "hot" | "warm" | "cold";
};
type Contact = { id: string; email?: string; phone?: string; company?: string; archived?: boolean };
type Invoice = { id: string; amount?: number; status?: string };
type Subscription = { id: string; amount?: number; currency?: string; cycle?: string; status?: string };
type QrItem = { id: string; scans?: number };
type NfcItem = { id: string; taps?: number };
type SocialItem = { id: string; platform?: string };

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
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let normalized = cleaned;
  if (lastComma > -1 && lastDot > -1) {
    normalized = lastComma > lastDot ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned.replace(/,/g, "");
  } else if (lastComma > -1) {
    normalized = cleaned.length - lastComma - 1 === 3 ? cleaned.replace(/,/g, "") : cleaned.replace(",", ".");
  } else if (lastDot > -1 && cleaned.length - lastDot - 1 === 3) {
    normalized = cleaned.replace(/\./g, "");
  }
  const n = Number(normalized);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function fmtMoney(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${Math.round(n).toLocaleString("es-CO")}`;
}

export default function AnalyticsPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [stages, setStages] = useState<Stage[]>(DEFAULT_STAGES);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [qrCodes, setQrCodes] = useState<QrItem[]>([]);
  const [nfcTags, setNfcTags] = useState<NfcItem[]>([]);
  const [social, setSocial] = useState<SocialItem[]>([]);

  function refresh() {
    setContacts(loadFromStorage<Contact[]>("contacts", []));
    setLeads(loadFromStorage<Lead[]>("leads", []));
    const st = loadFromStorage<Stage[]>("pipeline_stages", []);
    setStages(st.length > 0 ? st : DEFAULT_STAGES);
    setInvoices(loadFromStorage<Invoice[]>("cartera_invoices", []));
    setSubs(loadFromStorage<Subscription[]>("subscriptions", []));
    setQrCodes(loadFromStorage<QrItem[]>("dynamic_qr_codes", []));
    setNfcTags(loadFromStorage<NfcItem[]>("nfc_tags", []));
    setSocial(loadFromStorage<SocialItem[]>("social_interactions", []));
  }

  useEffect(() => {
    refresh();
  }, []);

  const activeContacts = useMemo(() => contacts.filter((c) => !c.archived), [contacts]);

  const summary = useMemo(() => {
    const kindMap = new Map(stages.map((s) => [s.id, s.kind]));
    let openValue = 0;
    let wonValue = 0;
    let wonDeals = 0;
    let lostDeals = 0;

    for (const l of leads) {
      const val = parseMoney(l.value);
      const kind = kindMap.get(l.stageId || "") || "open";
      if (kind === "won") {
        wonDeals += 1;
        wonValue += val;
      } else if (kind === "lost") {
        lostDeals += 1;
      } else {
        openValue += val;
      }
    }

    const closed = wonDeals + lostDeals;
    const winRate = closed > 0 ? Math.round((wonDeals / closed) * 100) : leads.length > 0 ? Math.round((wonDeals / leads.length) * 100) : 0;

    const paidInvoices = invoices.filter((i) => i.status === "paid").reduce((s, i) => s + (i.amount || 0), 0);
    const qrScans = qrCodes.reduce((s, q) => s + (q.scans || 0), 0);
    const nfcTaps = nfcTags.reduce((s, n) => s + (n.taps || 0), 0);

    return {
      openValue,
      wonValue,
      wonDeals,
      winRate,
      paidInvoices,
      qrScans,
      nfcTaps,
      activeSubs: subs.filter((s) => s.status === "activa" || s.status === "por_vencer").length,
    };
  }, [leads, stages, invoices, qrCodes, nfcTags, subs]);

  const funnel = useMemo(() => {
    const max = Math.max(1, ...stages.map((s) => leads.filter((l) => l.stageId === s.id).length));
    const palette = ["bg-blue-500", "bg-indigo-500", "bg-purple-500", "bg-fuchsia-500", "bg-emerald-500", "bg-slate-400"];
    return stages.map((st, idx) => {
      const list = leads.filter((l) => l.stageId === st.id);
      const val = list.reduce((s, l) => s + parseMoney(l.value), 0);
      return {
        id: st.id,
        name: st.name,
        count: list.length,
        value: val,
        pct: list.length > 0 ? Math.max(8, Math.round((list.length / max) * 100)) : 0,
        color: st.kind === "won" ? "bg-emerald-500" : st.kind === "lost" ? "bg-slate-400" : palette[idx % palette.length]!,
      };
    });
  }, [stages, leads]);

  const bySource = useMemo(() => {
    const map = new Map<string, { count: number; value: number }>();
    for (const l of leads) {
      const src = (l.source || "Sin fuente").trim() || "Sin fuente";
      const cur = map.get(src) || { count: 0, value: 0 };
      cur.count += 1;
      cur.value += parseMoney(l.value);
      map.set(src, cur);
    }
    const rows = [...map.entries()].sort((a, b) => b[1].count - a[1].count);
    const total = Math.max(1, leads.length);
    return rows.map(([source, data]) => ({
      source,
      count: data.count,
      value: data.value,
      pct: Math.round((data.count / total) * 100),
    }));
  }, [leads]);

  const byAssignee = useMemo(() => {
    const kindMap = new Map(stages.map((s) => [s.id, s.kind]));
    const map = new Map<string, { deals: number; won: number; value: number }>();
    for (const l of leads) {
      const rep = (l.assignee || "Sin asignar").trim() || "Sin asignar";
      const cur = map.get(rep) || { deals: 0, won: 0, value: 0 };
      cur.deals += 1;
      cur.value += parseMoney(l.value);
      if (kindMap.get(l.stageId || "") === "won") cur.won += 1;
      map.set(rep, cur);
    }
    return [...map.entries()]
      .map(([name, data]) => ({
        name,
        deals: data.deals,
        won: data.won,
        value: data.value,
        rate: data.deals > 0 ? Math.round((data.won / data.deals) * 100) : 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [leads, stages]);

  function exportReport() {
    exportToCSV(
      funnel.map((f) => ({
        Etapa: f.name,
        Tratos: f.count,
        ValorEstimado: f.value,
      })),
      "analytics-pipeline-localrank"
    );
  }

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6 pb-24 md:pb-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <BarChart3 className="h-6 w-6 text-brand" />
              Analytics Real
            </h1>
            <p className="text-sm text-muted-foreground">
              Cálculo en vivo de tus Contactos, Pipeline, Cartera, QR/NFC y Social — sin datos de ejemplo.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={refresh}
              className="flex items-center gap-1.5 rounded-md border bg-white px-3 py-2 text-xs font-medium hover:bg-gray-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Actualizar
            </button>
            <button
              onClick={exportReport}
              className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-xs font-medium text-white hover:bg-brand-hover"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar CSV
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Pipeline abierto</span>
              <DollarSign className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1 text-2xl font-bold">{fmtMoney(summary.openValue)}</p>
            <p className="text-[11px] text-muted-foreground">Ganado: {fmtMoney(summary.wonValue)}</p>
          </div>
          <div className="rounded-xl border bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Tasa de cierre</span>
              <Target className="h-4 w-4 text-blue-600" />
            </div>
            <p className="mt-1 text-2xl font-bold">{summary.winRate}%</p>
            <p className="text-[11px] text-muted-foreground">{summary.wonDeals} de {leads.length} tratos</p>
          </div>
          <div className="rounded-xl border bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Contactos activos</span>
              <Users className="h-4 w-4 text-purple-600" />
            </div>
            <p className="mt-1 text-2xl font-bold">{activeContacts.length}</p>
            <p className="text-[11px] text-muted-foreground">{social.length} interacciones sociales</p>
          </div>
          <div className="rounded-xl border bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">QR &amp; NFC</span>
              <QrCode className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-1 text-2xl font-bold">{summary.qrScans + summary.nfcTaps}</p>
            <p className="text-[11px] text-muted-foreground">{summary.qrScans} QR · {summary.nfcTaps} NFC</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Funnel */}
          <div className="rounded-xl border bg-white p-5">
            <h3 className="mb-4 font-semibold text-sm flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-brand" />
              Embudo real del Pipeline
            </h3>
            <div className="space-y-3">
              {funnel.map((f) => (
                <div key={f.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">{f.name}</span>
                    <span className="text-muted-foreground">
                      <strong className="text-gray-900">{f.count}</strong> · {fmtMoney(f.value)}
                    </span>
                  </div>
                  <div className="h-5 w-full overflow-hidden rounded bg-slate-100">
                    <div
                      className={`h-full rounded ${f.color} transition-all duration-500`}
                      style={{ width: `${f.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Sources */}
          <div className="rounded-xl border bg-white p-5">
            <h3 className="mb-4 font-semibold text-sm">Origen de tus leads</h3>
            {bySource.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                Asigna el campo <strong>Fuente del lead</strong> en Pipeline para ver qué canal trae más ventas.
              </p>
            ) : (
              <div className="space-y-3">
                {bySource.map((src) => (
                  <div key={src.source} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">{src.source}</span>
                      <span className="text-muted-foreground">
                        <strong className="text-gray-900">{src.count}</strong> ({src.pct}%) · {fmtMoney(src.value)}
                      </span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(4, src.pct)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Rep Performance */}
        <div className="rounded-xl border bg-white overflow-hidden">
          <div className="border-b px-5 py-3.5 bg-slate-50">
            <h3 className="font-semibold text-sm">Rendimiento por asesor asignado</h3>
          </div>
          {byAssignee.length === 0 ? (
            <p className="p-8 text-center text-xs text-muted-foreground">Aún no hay oportunidades registradas en Pipeline.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b bg-slate-50/50 text-left text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Asesor</th>
                    <th className="px-4 py-3 text-center font-semibold">Tratos</th>
                    <th className="px-4 py-3 text-center font-semibold">Ganados</th>
                    <th className="px-4 py-3 text-center font-semibold">Tasa</th>
                    <th className="px-5 py-3 text-right font-semibold">Valor total</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {byAssignee.map((rep) => (
                    <tr key={rep.name} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-medium">{rep.name}</td>
                      <td className="px-4 py-3 text-center">{rep.deals}</td>
                      <td className="px-4 py-3 text-center font-semibold text-emerald-700">{rep.won}</td>
                      <td className="px-4 py-3 text-center">{rep.rate}%</td>
                      <td className="px-5 py-3 text-right font-bold text-brand">{fmtMoney(rep.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
