"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, Download, RefreshCw, Smartphone } from "lucide-react";
import { exportLocalBackupFile, reportClientError } from "@/lib/client-error-report";

function RecoveryScreen({ title, description, onRetry, module }: { title: string; description: string; onRetry?: () => void; module: string }) {
  return <main className="flex min-h-[70dvh] items-center justify-center bg-slate-50 p-4">
    <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
      <div className="flex items-start gap-3"><span className="rounded-xl bg-amber-50 p-2.5 text-amber-700"><AlertTriangle className="h-5 w-5" /></span><div><h1 className="text-lg font-bold text-slate-900">No se pudo abrir esta pantalla</h1><p className="mt-1 text-sm text-slate-600">{description}</p></div></div>
      <div className="mt-5 grid gap-2 sm:grid-cols-3">
        {onRetry && <button type="button" onClick={onRetry} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-700 px-3 py-2.5 text-xs font-semibold text-white"><RefreshCw className="h-4 w-4" />Reintentar</button>}
        <button type="button" onClick={() => { void navigator.serviceWorker?.getRegistration().then(registration => registration?.update()).catch(() => undefined).finally(() => window.location.reload()); }} className="inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-200 px-3 py-2.5 text-xs font-semibold text-indigo-800"><Smartphone className="h-4 w-4" />Actualizar aplicación</button>
        <button type="button" onClick={exportLocalBackupFile} className="inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold text-slate-700"><Download className="h-4 w-4" />Exportar respaldo</button>
      </div>
      <p className="mt-4 text-[11px] text-slate-500">No se borraron ni modificaron tus datos locales. Si la pantalla sigue fallando, vuelve al inicio y abre el módulo otra vez.</p>
      <span className="sr-only">Módulo: {module}</span>
    </section>
  </main>;
}

type Props = { children: ReactNode; module: string };
type State = { error: Error | null };

export class ClientRecoveryBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State { return { error }; }

  componentDidCatch(error: Error, _info: ErrorInfo) { reportClientError(error, this.props.module); }

  render() {
    if (this.state.error) return <RecoveryScreen title="Error de la aplicación" description="La aplicación encontró un error al renderizar esta pantalla." onRetry={() => this.setState({ error: null })} module={this.props.module} />;
    return this.props.children;
  }
}

export function RouteRecoveryScreen({ error, reset, module }: { error: Error; reset: () => void; module: string }) {
  return <RecoveryScreen title="Error de la aplicación" description="Puedes reintentar, actualizar la aplicación o descargar primero un respaldo local." onRetry={reset} module={module} />;
}

export function GlobalRecoveryScreen({ error, reset }: { error: Error; reset: () => void }) {
  return <html lang="es"><body><RecoveryScreen title="Error de la aplicación" description="Hubo un problema al abrir LocalRank CRM. Tus datos guardados en el dispositivo siguen intactos." onRetry={reset} module="global" /></body></html>;
}
