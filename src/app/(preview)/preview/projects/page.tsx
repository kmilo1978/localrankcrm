"use client";
import { useState, useEffect, useRef } from "react";
import { Bot, CheckCircle2, ChevronDown, ChevronRight, ChevronUp, Circle, Copy, Edit3, FileText, FolderKanban, FolderPlus, ImagePlus, Paperclip, Plus, Send, Trash2, UserPlus, Users, X } from "lucide-react";
import { loadFromStorage, saveToStorage, generateId } from "@/lib/local-storage";
import { pushUndo } from "@/lib/undo-store";
import { RichEditor } from "@/components/rich-editor";

/**
 * Input that keeps local state while typing and only calls onCommit on blur/Enter.
 * This prevents parent re-renders from resetting the cursor on every keystroke.
 */
function DeferredInput({ value, onCommit, className, placeholder }: { value: string; onCommit: (v: string) => void; className?: string; placeholder?: string }) {
  const [local, setLocal] = useState(value);
  const prev = useRef(value);
  // Sync if parent changes the value externally (e.g. switching sections)
  useEffect(() => {
    if (value !== prev.current) { setLocal(value); prev.current = value; }
  }, [value]);
  return (
    <input
      value={local}
      onChange={e => setLocal(e.target.value)}
      onBlur={() => { if (local !== prev.current) { prev.current = local; onCommit(local); } }}
      onKeyDown={e => { if (e.key === "Enter") { e.currentTarget.blur(); } }}
      className={className}
      placeholder={placeholder}
    />
  );
}

type ProjectNote = { id: string; text: string; author: string; date: string };
type ProjectUpdate = { id: string; text: string; createdAt: string; kind?: "done" | "pending" };
type ProjectDailyLog = { id: string; date: string; hours: number; status: "completed" | "in_progress" | "unfinished"; note: string };
type ProjectTask = { id: string; title: string; done: boolean; assignee: string };
type ProjectSection = { id: string; title: string; content: string; type: "text" | "list" | "link" };
type ProjectFile = { id: string; name: string; data: string; addedAt: string };
type TeamMember = { id: string; name: string; role: string };
type SubProject = { id: string; name: string; description: string; tasks: ProjectTask[]; notes: ProjectNote[]; sections: ProjectSection[]; files: ProjectFile[]; team: TeamMember[]; color: string; progress?: number; updates?: ProjectUpdate[]; dailyLogs?: ProjectDailyLog[] };
type Project = {
  id: string; name: string; description: string; color: string;
  subProjects: SubProject[]; tasks: ProjectTask[]; notes: ProjectNote[];
  sections: ProjectSection[]; files: ProjectFile[]; team: TeamMember[];
  createdAt: string;
  progress?: number;
  updates?: ProjectUpdate[];
  dailyLogs?: ProjectDailyLog[];
};

const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444", "#06b6d4", "#ec4899", "#f97316"];

const SEED: Project[] = [
  { id: "p1", name: "Migracion CRM Enterprise", description: "Migrar datos del sistema anterior al nuevo CRM. Incluye contactos, empresas, pipeline y configuraciones.", color: "#3b82f6", createdAt: "2026-07-01",
    tasks: [{ id: "t1", title: "Exportar CSV", done: true, assignee: "Juan" }, { id: "t2", title: "Mapear campos", done: true, assignee: "Ana" }, { id: "t3", title: "Importar contactos", done: false, assignee: "Juan" }],
    notes: [{ id: "n1", text: "Cliente aprobo timeline de 6 semanas", author: "Admin", date: "2026-07-15" }],
    sections: [{ id: "sec1", title: "Objetivos", content: "1. Migrar 100% de contactos activos\n2. Preservar historial de conversaciones\n3. Mantener pipeline sin interrupciones", type: "text" }, { id: "sec2", title: "Recursos", content: "https://docs.google.com/spreadsheet/migracion\nhttps://notion.so/plan-migracion", type: "link" }],
    files: [{ id: "f1", name: "Plan-Migracion.pdf", data: "", addedAt: "2026-07-05" }, { id: "f2", name: "Mapeo-Campos.xlsx", data: "", addedAt: "2026-07-08" }],
    team: [{ id: "tm1", name: "Juan Perez", role: "Lider tecnico" }, { id: "tm2", name: "Ana Lopez", role: "QA" }],
    subProjects: [
      { id: "sp1", name: "Fase 1 - Datos", description: "Contactos y empresas", color: "#06b6d4", tasks: [{ id: "st1", title: "Exportar contactos", done: true, assignee: "Juan" }, { id: "st2", title: "Validar duplicados", done: false, assignee: "Ana" }], notes: [{ id: "sn1", text: "Usar campo email como key", author: "Juan", date: "2026-07-10" }], sections: [], files: [], team: [] },
      { id: "sp2", name: "Fase 2 - Pipeline", description: "Oportunidades y deals", color: "#f59e0b", tasks: [{ id: "st3", title: "Mapear etapas", done: false, assignee: "" }], notes: [], sections: [], files: [], team: [] },
    ],
  },
  { id: "p2", name: "Campana Outbound Q3", description: "500 prospectos B2B multicanal — email, LinkedIn, WhatsApp", color: "#10b981", createdAt: "2026-07-15",
    tasks: [{ id: "t4", title: "Definir ICP", done: true, assignee: "Maria" }, { id: "t5", title: "Crear secuencias", done: false, assignee: "Maria" }],
    notes: [], sections: [{ id: "sec3", title: "Brief", content: "Objetivo: 50 reuniones agendadas en 8 semanas\nCanales: Email (primario), LinkedIn (secundario), WhatsApp (follow-up)", type: "text" }],
    files: [], team: [{ id: "tm3", name: "Maria Gomez", role: "SDR" }],
    subProjects: [
      { id: "sp4", name: "Email", description: "Secuencia de emails frios", color: "#3b82f6", tasks: [{ id: "st4", title: "Redactar 5 emails", done: false, assignee: "Maria" }], notes: [], sections: [], files: [], team: [] },
      { id: "sp5", name: "LinkedIn", description: "Conexiones + mensajes", color: "#8b5cf6", tasks: [], notes: [], sections: [], files: [], team: [] },
    ],
  },
];

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [selectedSub, setSelectedSub] = useState<string | null>(null);
  const [showNewProject, setShowNewProject] = useState(false);
  const [showNewSub, setShowNewSub] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", color: COLORS[0]! });
  const [taskInput, setTaskInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [updateInput, setUpdateInput] = useState("");
  const [pendingInput, setPendingInput] = useState("");
  const [dailyHours, setDailyHours] = useState("2");
  const [dailyStatus, setDailyStatus] = useState<ProjectDailyLog["status"]>("in_progress");
  const [dailyNote, setDailyNote] = useState("");
  const [sectionForm, setSectionForm] = useState({ title: "", content: "", type: "text" as ProjectSection["type"] });
  const [showAddSection, setShowAddSection] = useState(false);
  const [memberInput, setMemberInput] = useState({ name: "", role: "" });
  const [aiInput, setAiInput] = useState("");
  const [aiResponse, setAiResponse] = useState("");
  const [activeTab, setActiveTab] = useState<"tasks" | "sections" | "files" | "team" | "notes" | "ai">("tasks");
  const [toast, setToast] = useState("");
  const [previewFile, setPreviewFile] = useState<ProjectFile | null>(null);
  const [previewText, setPreviewText] = useState("");
  const [previewError, setPreviewError] = useState("");
  const [editingProject, setEditingProject] = useState(false);
  const [editProjectForm, setEditProjectForm] = useState({ name: "", description: "", color: "" });
  const [projectSearch, setProjectSearch] = useState("");

  useEffect(() => { setProjects(loadFromStorage("projects_v3", SEED)); }, []);

  /** Functional save — always operates on the latest state to avoid stale-closure bugs */
  function save(updater: Project[] | ((prev: Project[]) => Project[])) {
    setProjects(prev => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      saveToStorage("projects_v3", next);
      return next;
    });
  }

  /** Helper: update only the currently selected project/sub-project */
  function updateCurrent(mutate: (p: Project, spId: string | null) => Project) {
    save(prev => prev.map(p => p.id === selectedProject ? mutate(p, selectedSub) : p));
  }
  function notify(m: string) { setToast(m); setTimeout(() => setToast(""), 2500); }

  function addProjectUpdate(kind: "done" | "pending") {
    const text = (kind === "done" ? updateInput : pendingInput).trim();
    if (!text || !project) return;
    const update: ProjectUpdate = { id: generateId(), text, kind, createdAt: new Date().toISOString() };
    save(prev => prev.map(p => p.id !== selectedProject ? p : selectedSub
      ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, updates: [update, ...(sp.updates || [])] } : sp) }
      : { ...p, updates: [update, ...(p.updates || [])] }));
    if (kind === "done") setUpdateInput(""); else setPendingInput("");
    notify("Actualización agregada");
  }

  function deleteProjectUpdate(updateId: string) {
    save(prev => prev.map(p => p.id !== selectedProject ? p : selectedSub
      ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, updates: (sp.updates || []).filter(u => u.id !== updateId) } : sp) }
      : { ...p, updates: (p.updates || []).filter(u => u.id !== updateId) }));
  }

  function addDailyLog() {
    if (!project) return;
    const hours = Number(dailyHours);
    if (!Number.isFinite(hours) || hours < 0 || hours > 24) return;
    const log: ProjectDailyLog = { id: generateId(), date: new Date().toISOString().slice(0, 10), hours, status: dailyStatus, note: dailyNote.trim() };
    save(prev => prev.map(p => p.id !== selectedProject ? p : selectedSub
      ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, dailyLogs: [log, ...(sp.dailyLogs || [])] } : sp) }
      : { ...p, dailyLogs: [log, ...(p.dailyLogs || [])] }));
    setDailyNote("");
    notify("Jornada registrada");
  }

  function deleteDailyLog(logId: string) {
    save(prev => prev.map(p => p.id !== selectedProject ? p : selectedSub
      ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, dailyLogs: (sp.dailyLogs || []).filter(log => log.id !== logId) } : sp) }
      : { ...p, dailyLogs: (p.dailyLogs || []).filter(log => log.id !== logId) }));
  }

  const project = projects.find(p => p.id === selectedProject);
  const subProject = project?.subProjects.find(sp => sp.id === selectedSub);

  // Current context: either sub-project or project level
  const currentTasks = selectedSub && subProject ? subProject.tasks : project?.tasks || [];
  const currentNotes = selectedSub && subProject ? subProject.notes : project?.notes || [];
  const currentSections = selectedSub && subProject ? subProject.sections : project?.sections || [];
  const currentFiles = selectedSub && subProject ? subProject.files : project?.files || [];
  const currentTeam = selectedSub && subProject ? subProject.team : project?.team || [];
  const currentName = selectedSub && subProject ? subProject.name : project?.name || "";

  function createProject() {
    if (!form.name.trim()) return;
    const p: Project = { id: generateId(), name: form.name, description: form.description, color: form.color, subProjects: [], tasks: [], notes: [], sections: [], files: [], team: [], createdAt: new Date().toISOString().split("T")[0]! };
    save(prev => [...prev, p]);
    setSelectedProject(p.id); setSelectedSub(null);
    setForm({ name: "", description: "", color: COLORS[0]! }); setShowNewProject(false); notify("Proyecto creado");
  }

  function createSubProject() {
    if (!form.name.trim()) return;
    const sp: SubProject = { id: generateId(), name: form.name, description: form.description, color: form.color, tasks: [], notes: [], sections: [], files: [], team: [] };
    save(prev => prev.map(p => p.id === selectedProject ? { ...p, subProjects: [...p.subProjects, sp] } : p));
    setSelectedSub(sp.id); setForm({ name: "", description: "", color: COLORS[0]! }); setShowNewSub(false); notify("Sub-proyecto creado");
  }

  function deleteProject(id: string) {
    save(prev => {
      const deleted = prev.find(p => p.id === id);
      if (deleted) {
        const snapshot = [...prev];
        pushUndo({ label: `Proyecto eliminado: "${deleted.name}"`, undo: () => save(snapshot) });
      }
      return prev.filter(p => p.id !== id);
    });
    if (selectedProject === id) { setSelectedProject(null); setSelectedSub(null); }
  }

  function deleteSubProject(spId: string) {
    save(prev => prev.map(p => p.id === selectedProject ? { ...p, subProjects: p.subProjects.filter(sp => sp.id !== spId) } : p));
    if (selectedSub === spId) setSelectedSub(null);
  }

  function duplicateProject(p: Project) {
    const copy: Project = { ...p, id: generateId(), name: p.name + " (copia)", subProjects: p.subProjects.map(sp => ({ ...sp, id: generateId(), tasks: sp.tasks.map(t => ({ ...t, id: generateId(), done: false })) })), tasks: p.tasks.map(t => ({ ...t, id: generateId(), done: false })), createdAt: new Date().toISOString().split("T")[0]! };
    save(prev => [...prev, copy]); notify("Proyecto duplicado");
  }

  // Tasks
  function addTask() {
    if (!taskInput.trim()) return;
    const task: ProjectTask = { id: generateId(), title: taskInput, done: false, assignee: "" };
    if (selectedSub) {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, tasks: [...sp.tasks, task] } : sp) } : p));
    } else {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, tasks: [...p.tasks, task] } : p));
    }
    setTaskInput("");
  }

  function toggleTask(taskId: string) {
    save(prev => prev.map(p => {
      if (p.id !== selectedProject) return p;
      const sub = selectedSub ? p.subProjects.find(sp => sp.id === selectedSub) : undefined;
      const task = sub?.tasks.find(t => t.id === taskId) || (!selectedSub ? p.tasks.find(t => t.id === taskId) : undefined);
      if (!task) return p;
      const completed = !task.done;
      const scope = selectedSub && sub ? `${sub.name}: ` : "";
      const update: ProjectUpdate | null = completed ? { id: generateId(), text: `${scope}Tarea completada: ${task.title}`, createdAt: new Date().toISOString() } : null;
      const next = selectedSub
        ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, tasks: sp.tasks.map(t => t.id === taskId ? { ...t, done: completed } : t) } : sp) }
        : { ...p, tasks: p.tasks.map(t => t.id === taskId ? { ...t, done: completed } : t) };
      if (!update) return next;
      return selectedSub && sub
        ? { ...next, subProjects: next.subProjects.map(sp => sp.id === selectedSub ? { ...sp, updates: [update, ...(sp.updates || [])] } : sp) }
        : { ...next, updates: [update, ...(p.updates || [])] };
    }));
  }

  function deleteTask(taskId: string) {
    if (selectedSub) {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, tasks: sp.tasks.filter(t => t.id !== taskId) } : sp) } : p));
    } else {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, tasks: p.tasks.filter(t => t.id !== taskId) } : p));
    }
  }

  function moveTaskUp(taskId: string) {
    function reorder(tasks: ProjectTask[]) { const idx = tasks.findIndex(t => t.id === taskId); if (idx <= 0) return tasks; const a = [...tasks]; [a[idx - 1], a[idx]] = [a[idx]!, a[idx - 1]!]; return a; }
    if (selectedSub) { save(prev => prev.map(p => p.id === selectedProject ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, tasks: reorder(sp.tasks) } : sp) } : p)); }
    else { save(prev => prev.map(p => p.id === selectedProject ? { ...p, tasks: reorder(p.tasks) } : p)); }
  }

  function moveTaskDown(taskId: string) {
    function reorder(tasks: ProjectTask[]) { const idx = tasks.findIndex(t => t.id === taskId); if (idx >= tasks.length - 1) return tasks; const a = [...tasks]; [a[idx], a[idx + 1]] = [a[idx + 1]!, a[idx]!]; return a; }
    if (selectedSub) { save(prev => prev.map(p => p.id === selectedProject ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, tasks: reorder(sp.tasks) } : sp) } : p)); }
    else { save(prev => prev.map(p => p.id === selectedProject ? { ...p, tasks: reorder(p.tasks) } : p)); }
  }

  function editTaskTitle(taskId: string, newTitle: string) {
    if (selectedSub) { save(prev => prev.map(p => p.id === selectedProject ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, tasks: sp.tasks.map(t => t.id === taskId ? { ...t, title: newTitle } : t) } : sp) } : p)); }
    else { save(prev => prev.map(p => p.id === selectedProject ? { ...p, tasks: p.tasks.map(t => t.id === taskId ? { ...t, title: newTitle } : t) } : p)); }
  }

  // Notes
  function addNote() {
    if (!noteInput.trim()) return;
    const note: ProjectNote = { id: generateId(), text: noteInput, author: "Admin", date: new Date().toISOString().split("T")[0]! };
    if (selectedSub) {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, notes: [note, ...sp.notes] } : sp) } : p));
    } else {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, notes: [note, ...p.notes] } : p));
    }
    setNoteInput("");
  }

  // Sections
  function addSection() {
    if (!sectionForm.title.trim()) return;
    const sec: ProjectSection = { id: generateId(), title: sectionForm.title, content: sectionForm.content, type: sectionForm.type };
    if (selectedSub) {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, sections: [...sp.sections, sec] } : sp) } : p));
    } else {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, sections: [...p.sections, sec] } : p));
    }
    setSectionForm({ title: "", content: "", type: "text" }); setShowAddSection(false); notify("Seccion agregada");
  }

  function deleteSection(secId: string) {
    if (selectedSub) {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, sections: sp.sections.filter(s => s.id !== secId) } : sp) } : p));
    } else {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, sections: p.sections.filter(s => s.id !== secId) } : p));
    }
  }

  function updateSectionField(secId: string, field: "title" | "content", value: string) {
    if (selectedSub) {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, sections: sp.sections.map(s => s.id === secId ? { ...s, [field]: value } : s) } : sp) } : p));
    } else {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, sections: p.sections.map(s => s.id === secId ? { ...s, [field]: value } : s) } : p));
    }
  }

  // Files
  async function addFile() {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.json,.md,.markdown,.html,.htm";
    input.onchange = async () => {
      const files = Array.from(input.files || []);
      if (!files.length) return;
      try {
        const newFiles = await Promise.all(files.map(file => new Promise<ProjectFile>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error(`No se pudo leer ${file.name}`));
          reader.onload = () => resolve({ id: generateId(), name: file.name, data: String(reader.result || ""), addedAt: new Date().toISOString().split("T")[0]! });
          reader.readAsDataURL(file);
        })));
        if (selectedSub) {
          save(prev => prev.map(p => p.id === selectedProject ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, files: [...sp.files, ...newFiles] } : sp) } : p));
        } else {
          save(prev => prev.map(p => p.id === selectedProject ? { ...p, files: [...p.files, ...newFiles] } : p));
        }
        notify(`${newFiles.length} archivo(s) agregado(s)`);
      } catch (error) {
        notify(error instanceof Error ? error.message : "No se pudo leer el archivo");
      }
    };
    input.click();
  }

  async function openProjectFile(file: ProjectFile) {
    setPreviewFile(file);
    setPreviewText("");
    setPreviewError("");
    const extension = file.name.split(".").pop()?.toLowerCase() || "";
    const textExtensions = ["md", "markdown", "txt", "csv", "json", "html", "htm"];
    if (!file.data) {
      setPreviewError("Este archivo antiguo solo guardó el nombre y no tiene contenido para abrir. Vuelve a subirlo para guardarlo.");
      return;
    }
    if (textExtensions.includes(extension)) {
      try {
        const response = await fetch(file.data);
        setPreviewText(await response.text());
      } catch {
        setPreviewError("No se pudo abrir este archivo.");
      }
    }
  }

  function deleteFile(fileId: string) {
    if (selectedSub) {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, files: sp.files.filter(f => f.id !== fileId) } : sp) } : p));
    } else {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, files: p.files.filter(f => f.id !== fileId) } : p));
    }
  }

  // Team
  function addMember() {
    if (!memberInput.name.trim()) return;
    const m: TeamMember = { id: generateId(), name: memberInput.name, role: memberInput.role || "Miembro" };
    if (selectedSub) {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, team: [...sp.team, m] } : sp) } : p));
    } else {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, team: [...p.team, m] } : p));
    }
    setMemberInput({ name: "", role: "" }); notify("Miembro agregado");
  }

  function removeMember(mId: string) {
    if (selectedSub) {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, team: sp.team.filter(m => m.id !== mId) } : sp) } : p));
    } else {
      save(prev => prev.map(p => p.id === selectedProject ? { ...p, team: p.team.filter(m => m.id !== mId) } : p));
    }
  }

  // AI
  function askAI() {
    if (!aiInput.trim() || !project) return;
    const totalTasks = project.tasks.length + project.subProjects.reduce((s, sp) => s + sp.tasks.length, 0);
    const doneTasks = project.tasks.filter(t => t.done).length + project.subProjects.reduce((s, sp) => s + sp.tasks.filter(t => t.done).length, 0);
    const progress = totalTasks > 0 ? Math.round(doneTasks / totalTasks * 100) : 0;
    setAiResponse(`Proyecto: ${project.name}\nProgreso: ${progress}% (${doneTasks}/${totalTasks} tareas)\nSub-proyectos: ${project.subProjects.length}\n\n${project.subProjects.map(sp => `• ${sp.name}: ${sp.tasks.filter(t=>t.done).length}/${sp.tasks.length} tareas`).join("\n")}`);
    setAiInput("");
  }

  function getProgress(p: Project) {
    const total = p.tasks.length + p.subProjects.reduce((s, sp) => s + sp.tasks.length, 0);
    const done = p.tasks.filter(t => t.done).length + p.subProjects.reduce((s, sp) => s + sp.tasks.filter(t => t.done).length, 0);
    return total > 0 ? Math.round(done / total * 100) : 0;
  }

  function openEditProject() {
    if (!project) return;
    setEditProjectForm({ name: project.name, description: project.description, color: project.color });
    setEditingProject(true);
  }

  function saveProjectEdit() {
    if (!editProjectForm.name.trim() || !project) return;
    save(prev => prev.map(p => p.id === project.id ? { ...p, name: editProjectForm.name, description: editProjectForm.description, color: editProjectForm.color } : p));
    setEditingProject(false);
    notify("Proyecto actualizado");
  }

  const filteredProjects = projectSearch
    ? projects.filter(p => p.name.toLowerCase().includes(projectSearch.toLowerCase()) || p.description.toLowerCase().includes(projectSearch.toLowerCase()))
    : projects;

  return (
    <div className="flex h-full flex-col md:flex-row">
      {/* LEFT: Project list */}
      <div className="w-full md:w-60 shrink-0 border-b md:border-b-0 md:border-r bg-gray-50 flex flex-col max-h-44 md:max-h-none overflow-y-auto">
        <div className="p-3 border-b flex items-center justify-between">
          <h2 className="text-xs font-bold">Proyectos</h2>
          <button onClick={() => setShowNewProject(true)} className="rounded bg-brand text-white p-1.5 hover:bg-brand-hover"><Plus className="h-3.5 w-3.5" /></button>
        </div>
        <div className="px-2 pt-2">
          <input value={projectSearch} onChange={e => setProjectSearch(e.target.value)} placeholder="Buscar..." className="w-full rounded border px-2 py-1 text-[10px] focus:border-brand focus:outline-none" />
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredProjects.map(p => (
            <div key={p.id} className={`rounded-lg px-2.5 py-2 cursor-pointer transition-colors ${selectedProject === p.id ? "bg-brand/10 border border-brand/20" : "hover:bg-gray-100"}`} onClick={() => { setSelectedProject(p.id); setSelectedSub(null); }}>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                <span className="text-xs font-medium truncate flex-1">{p.name}</span>
                <span className="text-[9px] text-muted-foreground">{getProgress(p)}%</span>
              </div>
              {selectedProject === p.id && p.subProjects.length > 0 && (
                <div className="ml-4 mt-1 space-y-0.5">
                  {p.subProjects.map(sp => (
                    <button key={sp.id} onClick={e => { e.stopPropagation(); setSelectedSub(sp.id); }} className={`w-full text-left rounded px-2 py-1 text-[10px] ${selectedSub === sp.id ? "bg-brand/20 text-brand font-medium" : "text-muted-foreground hover:text-foreground"}`}>
                      <span className="inline-block h-1.5 w-1.5 rounded-full mr-1.5" style={{ backgroundColor: sp.color }} />{sp.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* RIGHT: Content */}
      <div className="flex-1 overflow-y-auto p-4 md:p-5">
        {project ? (
          <div className="max-w-4xl">
            {/* Breadcrumb */}
            <div className="flex items-center gap-1 text-xs text-muted-foreground mb-3">
              <button onClick={() => { setSelectedProject(null); setSelectedSub(null); }} className="hover:text-brand">Proyectos</button>
              <ChevronRight className="h-3 w-3" />
              <button onClick={() => setSelectedSub(null)} className={`hover:text-brand ${!selectedSub ? "text-foreground font-medium" : ""}`}>{project.name}</button>
              {selectedSub && subProject && <><ChevronRight className="h-3 w-3" /><span className="text-foreground font-medium">{subProject.name}</span></>}
            </div>

            {/* Header */}
            <div className="flex items-start justify-between mb-4">
              <div>
                {editingProject && !selectedSub ? (
                  <div className="space-y-2">
                    <input value={editProjectForm.name} onChange={e => setEditProjectForm({...editProjectForm, name: e.target.value})} className="text-lg font-bold rounded border px-2 py-1 w-full focus:border-brand focus:outline-none" />
                    <input value={editProjectForm.description} onChange={e => setEditProjectForm({...editProjectForm, description: e.target.value})} placeholder="Descripción" className="text-xs rounded border px-2 py-1 w-full focus:border-brand focus:outline-none" />
                    <div className="flex gap-1">{COLORS.map(c => <button key={c} onClick={() => setEditProjectForm({...editProjectForm, color: c})} className={`h-5 w-5 rounded-full border-2 ${editProjectForm.color === c ? "border-gray-800 scale-110" : "border-transparent"}`} style={{ backgroundColor: c }} />)}</div>
                    <div className="flex gap-2">
                      <button onClick={saveProjectEdit} className="rounded bg-brand px-3 py-1 text-xs text-white hover:bg-brand-hover">Guardar</button>
                      <button onClick={() => setEditingProject(false)} className="rounded border px-3 py-1 text-xs hover:bg-gray-50">Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <h1 className="text-lg font-bold flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: selectedSub && subProject ? subProject.color : project.color }} />
                      {currentName}
                    </h1>
                    <p className="text-xs text-muted-foreground">{selectedSub && subProject ? subProject.description : project.description}</p>
                  </>
                )}
              </div>
              <div className="flex gap-1">
                {!selectedSub && !editingProject && <button onClick={openEditProject} className="flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-gray-50" title="Editar proyecto"><Edit3 className="h-3 w-3" /></button>}
                {!selectedSub && <button onClick={() => setShowNewSub(true)} className="flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-gray-50"><FolderPlus className="h-3 w-3" />Sub-proyecto</button>}
                {!selectedSub && <button onClick={() => duplicateProject(project)} className="rounded border px-2 py-1 text-xs hover:bg-gray-50"><Copy className="h-3 w-3" /></button>}
                {selectedSub ? (
                  <button onClick={() => deleteSubProject(selectedSub)} className="rounded border px-2 py-1 text-xs text-red-500 hover:bg-red-50"><Trash2 className="h-3 w-3" /></button>
                ) : (
                  <button onClick={() => deleteProject(project.id)} className="rounded border px-2 py-1 text-xs text-red-500 hover:bg-red-50"><Trash2 className="h-3 w-3" /></button>
                )}
              </div>
            </div>

            {(() => {
              const target = selectedSub && subProject ? subProject : project;
              const total = selectedSub && subProject
                ? subProject.tasks.length
                : project.tasks.length + project.subProjects.reduce((sum, sp) => sum + sp.tasks.length, 0);
              const done = selectedSub && subProject
                ? subProject.tasks.filter(t => t.done).length
                : project.tasks.filter(t => t.done).length + project.subProjects.reduce((sum, sp) => sum + sp.tasks.filter(t => t.done).length, 0);
              const taskPercent = total ? Math.round(done / total * 100) : 0;
              const percent = Math.max(0, Math.min(100, target.progress ?? taskPercent));
              const updateProgress = (value: number) => save(prev => prev.map(p => p.id !== selectedProject ? p : selectedSub
                ? { ...p, subProjects: p.subProjects.map(sp => sp.id === selectedSub ? { ...sp, progress: value } : sp) }
                : { ...p, progress: value }));
              return <div className="mb-4 rounded-xl border bg-white p-4">
                <div className="mb-2 flex items-center justify-between gap-3 text-sm"><strong>Progreso de {selectedSub ? "la sección" : "el proyecto"}</strong><span className="shrink-0">{percent}% · {done}/{total} tareas</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${percent}%` }} /></div>
                <label className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="shrink-0">Ajustar progreso</span>
                  <input aria-label="Porcentaje de progreso" type="range" min="0" max="100" step="1" value={percent} onChange={e => updateProgress(Number(e.target.value))} className="h-2 w-full cursor-pointer accent-blue-700" />
                  <span className="w-9 text-right font-medium text-foreground">{percent}%</span>
                </label>
              </div>;
            })()}

            {/* Sub-projects nav (only at project level) */}
            {!selectedSub && project.subProjects.length > 0 && (
              <div className="mb-4 flex gap-2 flex-wrap">
                {project.subProjects.map(sp => {
                  const spDone = sp.tasks.filter(t => t.done).length;
                  const spPercent = sp.progress ?? (sp.tasks.length ? Math.round(spDone / sp.tasks.length * 100) : 0);
                  return (
                    <button key={sp.id} onClick={() => setSelectedSub(sp.id)} className="rounded-lg border px-3 py-2 text-left hover:shadow-sm transition-shadow min-w-[140px]">
                      <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: sp.color }} /><span className="text-xs font-medium">{sp.name}</span></div>
                      <div className="flex items-center gap-2 mt-1"><div className="flex-1 h-1 rounded-full bg-gray-200"><div className="h-full rounded-full" style={{ width: `${spPercent}%`, backgroundColor: sp.color }} /></div><span className="text-[9px] text-muted-foreground">{spPercent}%</span></div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* === UNIFIED VIEW: everything visible together === */}

            {/* Team bar */}
            {currentTeam.length > 0 && (
              <div className="flex items-center gap-2 mb-4 flex-wrap">
                <Users className="h-3.5 w-3.5 text-muted-foreground" />
                {currentTeam.map(m => <span key={m.id} className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-medium text-brand flex items-center gap-1">{m.name} <span className="text-brand/60">({m.role})</span><button onClick={() => removeMember(m.id)} className="ml-0.5 text-red-400 hover:text-red-600"><X className="h-2.5 w-2.5" /></button></span>)}
              </div>
            )}
            {/* Add team member inline form */}
            <div className="mb-4 flex items-center gap-2 flex-wrap">
              <UserPlus className="h-3.5 w-3.5 text-muted-foreground" />
              <input value={memberInput.name} onChange={e => setMemberInput({...memberInput, name: e.target.value})} placeholder="Nombre" className="rounded border px-2 py-1 text-xs w-32 focus:border-brand focus:outline-none" />
              <input value={memberInput.role} onChange={e => setMemberInput({...memberInput, role: e.target.value})} placeholder="Rol" className="rounded border px-2 py-1 text-xs w-24 focus:border-brand focus:outline-none" />
              <button onClick={addMember} disabled={!memberInput.name.trim()} className="rounded bg-brand px-2 py-1 text-xs text-white hover:bg-brand-hover disabled:opacity-50">Agregar</button>
            </div>

            <section className="mb-4 rounded-xl border bg-white p-4">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><FileText className="h-4 w-4 text-brand" />Actualizaciones: {currentName}</h2>
                <div className="mb-4 rounded-lg bg-muted/30 p-3">
                  <h3 className="mb-2 text-xs font-semibold">Registrar jornada de hoy</h3>
                  <div className="grid gap-2 sm:grid-cols-[100px_1fr_auto]">
                    <label className="text-[11px] text-muted-foreground">Horas
                      <input type="number" min="0" max="24" step="0.5" value={dailyHours} onChange={e => setDailyHours(e.target.value)} className="mt-1 w-full rounded-md border bg-white px-2 py-2 text-sm text-foreground" />
                    </label>
                    <label className="text-[11px] text-muted-foreground">Estado
                      <select value={dailyStatus} onChange={e => setDailyStatus(e.target.value as ProjectDailyLog["status"])} className="mt-1 w-full rounded-md border bg-white px-2 py-2 text-sm text-foreground"><option value="completed">Meta cumplida</option><option value="in_progress">En proceso</option><option value="unfinished">Faltó terminar</option></select>
                    </label>
                    <button type="button" onClick={addDailyLog} className="self-end rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white">Guardar jornada</button>
                  </div>
                  <textarea value={dailyNote} onChange={e => setDailyNote(e.target.value)} placeholder="¿Qué avanzaste o qué falta?" rows={2} className="mt-2 w-full rounded-lg border bg-white px-3 py-2 text-sm" />
                  <div className="mt-2 space-y-1">
                    {((selectedSub ? subProject?.dailyLogs : project.dailyLogs) || []).map(log => <div key={log.id} className="flex items-start justify-between gap-2 rounded border bg-white px-3 py-2 text-xs"><div><strong>{log.date} · {log.hours} h · {log.status === "completed" ? "Meta cumplida" : log.status === "in_progress" ? "En proceso" : "Faltó terminar"}</strong>{log.note && <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{log.note}</p>}</div><button type="button" onClick={() => deleteDailyLog(log.id)} aria-label="Borrar jornada" className="rounded p-1 text-red-600 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button></div>)}
                  </div>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <textarea value={updateInput} onChange={e => setUpdateInput(e.target.value)} placeholder="¿Qué se hizo? Escribe un avance, decisión o cambio…" rows={2} className="min-w-0 flex-1 resize-y rounded-lg border px-3 py-2 text-sm focus:border-brand focus:outline-none" />
                  <button type="button" onClick={() => addProjectUpdate("done")} disabled={!updateInput.trim()} className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-50"><Plus className="h-4 w-4" />Agregar actualización</button>
                </div>
                {((selectedSub ? subProject?.updates : project.updates) || []).length > 0 ? (
                  <ol className="mt-3 space-y-2">
                    {((selectedSub ? subProject?.updates : project.updates) || []).map(update => (
                      <li key={update.id} className="rounded-lg border-l-2 border-brand bg-muted/30 px-3 py-2">
                        <div className="flex items-start justify-between gap-2"><p className="whitespace-pre-wrap text-sm">{update.text}</p><button type="button" onClick={() => deleteProjectUpdate(update.id)} aria-label="Borrar actualización" className="rounded p-1 text-red-600 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button></div>
                        <time className="mt-1 block text-[11px] text-muted-foreground" dateTime={update.createdAt}>{new Date(update.createdAt).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })}</time>
                      </li>
                    ))}
                  </ol>
                ) : <p className="mt-2 text-xs text-muted-foreground">Aún no hay actualizaciones registradas.</p>}
            </section>

            {/* Custom sections (personalizable) */}
            <div className="space-y-3 mb-4">
              {currentSections.map(sec => (
                <div key={sec.id} className="rounded-lg border bg-white p-4">
                  <div className="flex items-center justify-between mb-2">
                    <DeferredInput value={sec.title} onCommit={v => updateSectionField(sec.id, "title", v)} className="text-sm font-semibold flex-1 bg-transparent border-0 p-0 focus:outline-none focus:ring-0" placeholder="Título de sección" />
                    <button onClick={() => deleteSection(sec.id)} className="text-muted-foreground hover:text-red-500 shrink-0 ml-2"><Trash2 className="h-3 w-3" /></button>
                  </div>
                  <RichEditor value={sec.content} onChange={() => {}} onBlurSave={(html) => updateSectionField(sec.id, "content", html)} placeholder="Edita el contenido..." minHeight="60px" />
                </div>
              ))}
              {/* Add section — always visible */}
              <div className="rounded-lg border border-dashed bg-gray-50/50 p-3 space-y-2">
                <input value={sectionForm.title} onChange={e => setSectionForm({...sectionForm, title: e.target.value})} placeholder="Titulo de seccion (ej: Objetivos, Brief, Recursos...)" className="w-full rounded border px-3 py-2 text-sm focus:border-brand focus:outline-none" />
                <RichEditor value={sectionForm.content} onChange={(html) => setSectionForm({...sectionForm, content: html})} placeholder="Contenido libre (texto, links, listas...)" minHeight="80px" />
                <button onClick={addSection} disabled={!sectionForm.title.trim()} className="rounded bg-brand px-3 py-1.5 text-xs text-white hover:bg-brand-hover disabled:opacity-50">+ Agregar seccion</button>
              </div>
            </div>

            {/* Tasks */}
            <div className="rounded-lg border bg-white p-4 mb-4">
              <h3 className="text-xs font-semibold uppercase text-muted-foreground mb-2">Tareas ({currentTasks.filter(t => t.done).length}/{currentTasks.length})</h3>
              <div className="space-y-1 mb-3 max-h-60 overflow-y-auto">
                {currentTasks.map(t => (
                  <div key={t.id} className="group flex items-center gap-1.5 rounded px-2 py-1.5 hover:bg-gray-50">
                    <div className="flex flex-col opacity-0 group-hover:opacity-100">
                      <button onClick={() => moveTaskUp(t.id)} className="text-muted-foreground hover:text-brand"><ChevronUp className="h-2.5 w-2.5" /></button>
                      <button onClick={() => moveTaskDown(t.id)} className="text-muted-foreground hover:text-brand"><ChevronDown className="h-2.5 w-2.5" /></button>
                    </div>
                    <button onClick={() => toggleTask(t.id)}>{t.done ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : <Circle className="h-4 w-4 text-muted-foreground" />}</button>
                    <DeferredInput value={t.title} onCommit={v => editTaskTitle(t.id, v)} className={`flex-1 text-sm bg-transparent border-0 p-0 focus:outline-none focus:ring-0 ${t.done ? "line-through text-muted-foreground" : ""}`} />
                    {t.assignee && <span className="text-[9px] text-muted-foreground bg-gray-100 rounded px-1.5 py-0.5">{t.assignee}</span>}
                    <button onClick={() => deleteTask(t.id)} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-red-500"><Trash2 className="h-3 w-3" /></button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input value={taskInput} onChange={e => setTaskInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") addTask(); }} placeholder="Nueva tarea..." className="flex-1 rounded border px-3 py-1.5 text-sm focus:border-brand focus:outline-none" />
                <button onClick={addTask} disabled={!taskInput.trim()} className="rounded bg-brand px-3 py-1.5 text-xs text-white hover:bg-brand-hover disabled:opacity-50">+</button>
              </div>
            </div>

            {/* Files */}
            {(currentFiles.length > 0 || true) && (
            <div className="rounded-lg border bg-white p-4 mb-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold uppercase text-muted-foreground flex items-center gap-1"><Paperclip className="h-3 w-3" />Archivos ({currentFiles.length})</h3>
                <button onClick={addFile} className="flex items-center gap-1 rounded border px-2 py-1 text-[10px] hover:bg-gray-50"><ImagePlus className="h-3 w-3" />Subir</button>
              </div>
              {currentFiles.length > 0 && (
                <div className="flex gap-2 flex-wrap">
                  {currentFiles.map(f => (
                    <div key={f.id} className="group relative w-28 rounded border bg-white p-1.5">
                      <button type="button" onClick={() => void openProjectFile(f)} className="flex w-full flex-col items-center rounded p-1 text-center hover:bg-gray-50" title={`Abrir ${f.name}`}>
                        {f.data.startsWith("data:image/") ? <img src={f.data} alt={f.name} className="h-14 w-full rounded object-cover" /> : <FileText className="mx-auto h-8 w-8 text-brand" />}
                        <span className="mt-1 w-full truncate text-[9px]">{f.name}</span>
                        <span className="mt-0.5 text-[9px] font-medium text-brand">Abrir</span>
                      </button>
                      <button type="button" onClick={() => deleteFile(f.id)} aria-label={`Borrar ${f.name}`} className="absolute right-0.5 top-0.5 rounded-full bg-red-500 p-1 text-white"><X className="h-2.5 w-2.5" /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            )}

            {/* Notes */}
            <div className="rounded-lg border bg-white p-4 mb-4">
              <h3 className="text-xs font-semibold uppercase text-muted-foreground mb-2">Notas ({currentNotes.length})</h3>
              <div className="flex gap-2 mb-2">
                <input value={noteInput} onChange={e => setNoteInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") addNote(); }} placeholder="Agregar nota rapida..." className="flex-1 rounded border px-3 py-1.5 text-sm focus:border-brand focus:outline-none" />
                <button onClick={addNote} disabled={!noteInput.trim()} className="rounded bg-brand px-3 py-1.5 text-xs text-white hover:bg-brand-hover disabled:opacity-50">+</button>
              </div>
              {currentNotes.length > 0 && (
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {currentNotes.map(n => (
                    <div key={n.id} className="rounded bg-gray-50 px-2.5 py-1.5 text-xs break-all"><span>{n.text}</span> <span className="text-[9px] text-muted-foreground">— {n.author}, {n.date}</span></div>
                  ))}
                </div>
              )}
            </div>

            {/* AI */}
            <div className="rounded-lg border bg-white p-4">
              <h3 className="text-xs font-semibold uppercase text-muted-foreground mb-2 flex items-center gap-1"><Bot className="h-3.5 w-3.5 text-brand" />Preguntale a la IA</h3>
              <div className="flex gap-2">
                <input value={aiInput} onChange={e => setAiInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") askAI(); }} placeholder="Progreso? Tareas pendientes? Equipo?" className="flex-1 rounded border px-3 py-1.5 text-sm focus:border-brand focus:outline-none" />
                <button onClick={askAI} disabled={!aiInput.trim()} className="rounded bg-brand p-1.5 text-white hover:bg-brand-hover disabled:opacity-50"><Send className="h-3.5 w-3.5" /></button>
              </div>
              {aiResponse && <div className="mt-2 rounded bg-gray-50 p-3 text-xs whitespace-pre-wrap break-all">{aiResponse}</div>}
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center text-muted-foreground gap-3">
            <FolderKanban className="h-12 w-12 text-gray-300" />
            <p className="text-sm">Selecciona o crea un proyecto</p>
            <button onClick={() => setShowNewProject(true)} className="rounded-md bg-brand px-4 py-2 text-sm text-white hover:bg-brand-hover">Nuevo proyecto</button>
          </div>
        )}
      </div>

      {/* New Project Modal */}
      {showNewProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-2xl mx-4">
            <div className="flex justify-between mb-3"><h3 className="text-sm font-bold">Nuevo proyecto</h3><button onClick={() => setShowNewProject(false)} className="rounded p-1 hover:bg-gray-100"><X className="h-4 w-4" /></button></div>
            <div className="space-y-3">
              <input value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="Nombre *" className="w-full rounded border px-3 py-2 text-sm focus:border-brand focus:outline-none" />
              <input value={form.description} onChange={e => setForm({...form, description: e.target.value})} placeholder="Descripcion" className="w-full rounded border px-3 py-2 text-sm focus:border-brand focus:outline-none" />
              <div className="flex gap-1">{COLORS.map(c => <button key={c} onClick={() => setForm({...form, color: c})} className={`h-6 w-6 rounded-full border-2 ${form.color === c ? "border-gray-800 scale-110" : "border-transparent"}`} style={{ backgroundColor: c }} />)}</div>
              <button onClick={createProject} disabled={!form.name.trim()} className="w-full rounded bg-brand py-2 text-sm text-white hover:bg-brand-hover disabled:opacity-50">Crear</button>
            </div>
          </div>
        </div>
      )}

      {/* New Sub-Project Modal */}
      {showNewSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-2xl mx-4">
            <div className="flex justify-between mb-3"><h3 className="text-sm font-bold">Nuevo sub-proyecto en {project?.name}</h3><button onClick={() => setShowNewSub(false)} className="rounded p-1 hover:bg-gray-100"><X className="h-4 w-4" /></button></div>
            <div className="space-y-3">
              <input value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="Nombre *" className="w-full rounded border px-3 py-2 text-sm focus:border-brand focus:outline-none" />
              <input value={form.description} onChange={e => setForm({...form, description: e.target.value})} placeholder="Descripcion" className="w-full rounded border px-3 py-2 text-sm focus:border-brand focus:outline-none" />
              <div className="flex gap-1">{COLORS.map(c => <button key={c} onClick={() => setForm({...form, color: c})} className={`h-6 w-6 rounded-full border-2 ${form.color === c ? "border-gray-800 scale-110" : "border-transparent"}`} style={{ backgroundColor: c }} />)}</div>
              <button onClick={createSubProject} disabled={!form.name.trim()} className="w-full rounded bg-brand py-2 text-sm text-white hover:bg-brand-hover disabled:opacity-50">Crear sub-proyecto</button>
            </div>
          </div>
        </div>
      )}

      {previewFile && (() => {
        const extension = previewFile.name.split(".").pop()?.toLowerCase() || "";
        const isImage = previewFile.data.startsWith("data:image/");
        const isHtml = extension === "html" || extension === "htm";
        const isPdf = extension === "pdf";
        const isText = ["md", "markdown", "txt", "csv", "json"].includes(extension);
        return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3 md:p-6" role="dialog" aria-modal="true" aria-label={`Vista previa de ${previewFile.name}`} onClick={() => setPreviewFile(null)}>
          <div className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border bg-white" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
              <div className="min-w-0"><h2 className="truncate text-sm font-semibold">{previewFile.name}</h2><p className="text-[10px] text-muted-foreground">Vista previa del archivo</p></div>
              <div className="flex shrink-0 items-center gap-2">
                {previewFile.data && <a href={previewFile.data} download={previewFile.name} className="rounded border px-2.5 py-1.5 text-xs hover:bg-gray-50">Descargar</a>}
                <button type="button" onClick={() => setPreviewFile(null)} aria-label="Cerrar vista previa" className="rounded p-1.5 hover:bg-gray-100"><X className="h-4 w-4" /></button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto bg-slate-50 p-3 md:p-5">
              {previewError ? <p className="rounded border bg-white p-4 text-sm text-slate-600">{previewError}</p>
                : isImage ? <img src={previewFile.data} alt={previewFile.name} className="mx-auto max-h-[75dvh] max-w-full object-contain" />
                : isHtml ? <iframe title={`Vista previa de ${previewFile.name}`} srcDoc={previewText} sandbox="" className="h-[72dvh] w-full rounded border bg-white" />
                : isPdf ? <iframe title={`Vista previa de ${previewFile.name}`} src={previewFile.data} sandbox="allow-same-origin" className="h-[72dvh] w-full rounded border bg-white" />
                : isText ? <pre className="min-h-full whitespace-pre-wrap break-words rounded border bg-white p-4 text-xs leading-relaxed text-slate-800">{previewText}</pre>
                : <div className="rounded border bg-white p-5 text-sm text-slate-600">Este formato se puede descargar, pero no tiene vista previa en el CRM.</div>}
            </div>
          </div>
        </div>;
      })()}

      {toast && <div className="fixed bottom-4 right-4 z-50 rounded-lg bg-gray-900 px-4 py-3 text-sm text-white shadow-lg">{toast}</div>}
    </div>
  );
}
