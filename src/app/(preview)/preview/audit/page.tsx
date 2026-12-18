"use client";
import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Headphones, History, Search, User, XCircle, Zap } from "lucide-react";
import { loadAuditLogs, type AuditEntry } from "@/lib/support-store";

const TYPE_ICONS = {
  change: History,
  workflow: Zap,
  login: User,
  error: AlertCircle,
  support: Headphones,
};

export default function AuditPage() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const refresh = () => setLogs(loadAuditLogs());
    refresh();
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ key?: string }>).detail;
      if (!detail || detail.key === "support_audit_logs") refresh();
    };
    window.addEventListener("localrank-storage", handler);
    return () => window.removeEventListener("localrank-storage", handler);
  }, []);

  const filtered = logs
    .filter((l) => filter === "all" || l.type === filter)
    .filter(
      (l) =>
        !search ||
        l.action.toLowerCase().includes(search.toLowerCase()) ||
        l.detail.toLowerCase().includes(search.toLowerCase()) ||
        l.user.toLowerCase().includes(search.toLowerCase()) ||
        l.target.toLowerCase().includes(search.toLowerCase())
    );

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <History className="h-6 w-6 text-brand" />Auditoría & Registro de Actividad
          </h1>
          <p className="text-sm text-muted-foreground">
            Registro real de acciones ejecutadas en Soporte, Macros, Asignación automática, SLA, CSAT y Centro de Ayuda.
          </p>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar evento..."
              className="w-56 rounded-md border bg-background py-2 pl-8 pr-3 text-sm focus:border-brand focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {[
              { key: "all", label: "Todos" },
              { key: "support", label: "Soporte" },
              { key: "workflow", label: "Reglas" },
              { key: "change", label: "Cambios" },
              { key: "error", label: "Errores" },
              { key: "login", label: "Accesos" },
            ].map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${filter === key ? "bg-brand text-white" : "border hover:bg-muted"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-lg border bg-card overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              <History className="mx-auto mb-2 h-8 w-8 opacity-30" />
              {logs.length === 0
                ? "Todavía no hay eventos registrados. Al usar la Bandeja Unificada, Macros, SLA o el Widget Web aparecerán aquí en tiempo real."
                : "Sin resultados para este filtro."}
            </div>
          ) : (
            <div className="divide-y">
              {filtered.map((log) => {
                const Icon = TYPE_ICONS[log.type] || History;
                return (
                  <div key={log.id} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/40">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        log.status === "success" ? "bg-emerald-100" : log.status === "error" ? "bg-red-100" : "bg-muted"
                      }`}
                    >
                      {log.status === "success" ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                      ) : log.status === "error" ? (
                        <XCircle className="h-4 w-4 text-red-700" />
                      ) : (
                        <Icon className="h-4 w-4 text-muted-foreground" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium">{log.action}</p>
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px]">{log.target}</span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">{log.detail}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] text-muted-foreground">{log.time}</p>
                      <p className="text-[11px] text-muted-foreground">{log.user}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
