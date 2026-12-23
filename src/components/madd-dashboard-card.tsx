import Link from "next/link";
import { ArrowRight, BookOpenCheck, Bot, PanelsTopLeft } from "lucide-react";
import { MADD_STAGES } from "@/lib/madd-store";

export function MaddDashboardCard() {
  return <section className="rounded-2xl border border-indigo-200 bg-white p-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-start gap-2.5"><span className="rounded-lg bg-indigo-50 p-2 text-indigo-700"><BookOpenCheck className="h-4 w-4" /></span><div><h2 className="text-sm font-bold text-slate-800">Metodología de Desarrollo MADD</h2><p className="mt-1 max-w-2xl text-xs text-slate-600">Una guía por etapas para planear, construir, auditar y mantener continuidad entre agentes de IA. Consulta MADD antes de iniciar cada desarrollo.</p></div></div><Link href="/madd" className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-3 py-2 text-xs font-semibold text-white">Consultar metodología MADD <ArrowRight className="h-3.5 w-3.5" /></Link></div>
    <div className="mt-3 flex flex-wrap gap-1.5">{MADD_STAGES.slice(0, 6).map((stage, index) => <span key={stage.id} className="rounded-full border bg-slate-50 px-2 py-1 text-[10px] text-slate-600">{index + 1}. {stage.title}</span>)}<span className="self-center text-[10px] text-slate-500">+ 6 etapas</span></div>
    <div className="mt-3 flex flex-wrap gap-2"><Link href="/madd?view=visual" className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-medium"><PanelsTopLeft className="h-3.5 w-3.5" />Guía visual HTML</Link><Link href="/madd?tab=assistant" className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-medium"><Bot className="h-3.5 w-3.5" />Asistente MADD</Link></div>
  </section>;
}
