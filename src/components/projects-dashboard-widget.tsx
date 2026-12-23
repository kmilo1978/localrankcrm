"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, FolderKanban } from "lucide-react";
import { loadFromStorage } from "@/lib/local-storage";

type DashboardProject = {
  id: string;
  name: string;
  description?: string;
  scale?: "focus" | "queue" | "parking" | "done";
  showOnDashboard?: boolean;
  progress?: number;
  deadline?: string;
  tasks?: { done?: boolean }[];
  category?: string;
};

const SCALE_STYLE = {
  focus: { label: "Foco principal", color: "bg-orange-50 text-orange-700 border-orange-200" },
  queue: { label: "En cola", color: "bg-sky-50 text-sky-700 border-sky-200" },
  parking: { label: "Estacionamiento", color: "bg-slate-100 text-slate-700 border-slate-200" },
  done: { label: "Terminado", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

export function ProjectsDashboardWidget({ href = "/projects" }: { href?: string }) {
  const [projects, setProjects] = useState<DashboardProject[]>([]);

  useEffect(() => {
    const load = () => setProjects(loadFromStorage<DashboardProject[]>("projects_v3", []).filter((item) => item.showOnDashboard));
    load();
    const onStorage = (event: Event) => {
      const custom = event as CustomEvent<{ key?: string }>;
      if (event.type === "storage" || custom.detail?.key === "projects_v3") load();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("localrank-storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("localrank-storage", onStorage);
    };
  }, []);

  if (!projects.length) return null;
  const ordered = [...projects].sort((a, b) => ({ focus: 0, queue: 1, parking: 2, done: 3 }[a.scale || "parking"] - { focus: 0, queue: 1, parking: 2, done: 3 }[b.scale || "parking"]));

  return <section className="rounded-2xl border border-slate-200 bg-white p-4">
    <div className="mb-3 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2"><FolderKanban className="h-4 w-4 text-indigo-600" /><div><h2 className="text-sm font-bold text-slate-800">Proyectos fijados</h2><p className="text-[11px] text-slate-500">{projects.length} en Dashboard</p></div></div>
      <Link href={href} className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline">Abrir Proyectos <ArrowRight className="h-3.5 w-3.5" /></Link>
    </div>
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {ordered.slice(0, 6).map((project) => {
        const scale = SCALE_STYLE[project.scale || "parking"];
        const computed = project.tasks?.length ? Math.round(project.tasks.filter((task) => task.done).length / project.tasks.length * 100) : 0;
        const progress = Math.max(0, Math.min(100, project.progress ?? computed));
        return <Link key={project.id} href={href} className="rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
          <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-xs font-semibold text-slate-800">{project.name}</p>{project.category && <p className="truncate text-[10px] text-slate-500">{project.category}</p>}</div><span className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold ${scale.color}`}>{scale.label}</span></div>
          {project.description && <p className="mt-1 line-clamp-2 text-[10px] text-slate-600">{project.description}</p>}
          <div className="mt-2 flex items-center gap-2"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${progress}%` }} /></div><span className="text-[10px] font-medium text-slate-600">{progress}%</span></div>
          {project.deadline && <p className="mt-1 text-[10px] text-slate-500">Fecha límite: {project.deadline}</p>}
        </Link>;
      })}
    </div>
  </section>;
}
