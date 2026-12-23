"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpenCheck, Bot, Check, CheckSquare, Copy, Download, ExternalLink, FilePlus2, Maximize2, MessageCircle, Plus, Save, Search, Upload, X } from "lucide-react";
import { crmAI } from "@/lib/ai-client";
import { loadFromStorage, saveToStorage } from "@/lib/local-storage";
import { loadMaddDocuments, loadMaddPrompts, MADD_STAGES, markdownHtml, saveMaddDocuments, saveMaddPrompts, type MaddDocument, type MaddPrompt } from "@/lib/madd-store";

type Pane = "guide" | "documents" | "assistant" | "prompts";
const panels: { id: Pane; label: string }[] = [{ id: "guide", label: "Guía y checklist" }, { id: "documents", label: "Biblioteca" }, { id: "assistant", label: "Asistente MADD" }, { id: "prompts", label: "Prompts" }];

export default function MaddPage() {
  const [pane, setPane] = useState<Pane>("guide");
  const [documents, setDocuments] = useState<MaddDocument[]>([]);
  const [prompts, setPrompts] = useState<MaddPrompt[]>([]);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [selectedDocument, setSelectedDocument] = useState<string>("");
  const [query, setQuery] = useState("");
  const [activeDoc, setActiveDoc] = useState<MaddDocument | null>(null);
  const [editingDoc, setEditingDoc] = useState<MaddDocument | null>(null);
  const [fullScreen, setFullScreen] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [promptDraft, setPromptDraft] = useState<MaddPrompt | null>(null);
  const [promptSearch, setPromptSearch] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "assistant") setPane("assistant");
    const initialDocs = loadMaddDocuments();
    setDocuments(initialDocs);
    setPrompts(loadMaddPrompts());
    setChecked(loadFromStorage<Record<string, boolean>>("madd_checklist_v1", {}));
    void (async () => {
      const bundled = ["MADD_Framework.md", "MADD_Backend_Framework.md", "MADD_Backend_Guia_Visual.html"];
      let next = [...initialDocs];
      for (const name of bundled) {
        try {
          const response = await fetch(`/madd/${name}`, { cache: "no-store" });
          if (!response.ok) continue;
          const content = await response.text();
          const type = name.endsWith(".html") ? "html" as const : "markdown" as const;
          const current = next.find(doc => doc.name === name);
          if (current) next = next.map(doc => doc.id !== current.id ? doc : { ...doc, content, type, description: current.description || "Documento MADD oficial", category: name.includes("Backend") ? "Backend" : "Metodología" });
          else next.push({ id: `madd-bundled-${name}`, name, description: "Documento MADD oficial", category: name.includes("Backend") ? "Backend" : "Metodología", type, content, version: 1, current: true, updatedAt: new Date().toISOString(), history: [] });
        } catch { /* el usuario puede importar los documentos desde Biblioteca */ }
      }
      setDocuments(next); saveMaddDocuments(next);
      if (params.get("view") === "visual") {
        setPane("guide");
        const visualName = params.get("doc") === "backend" ? "MADD_Backend_Guia_Visual.html" : "MADD_Guia_Visual.html";
        const doc = next.find(item => item.name === visualName) || next.find(item => item.type === "html");
        if (doc) setActiveDoc(doc);
      }
    })();
  }, []);

  const markdownDocs = useMemo(() => documents.filter(doc => doc.type === "markdown" && doc.current), [documents]);
  const filteredDocs = documents.filter(doc => `${doc.name} ${doc.description} ${doc.category}`.toLowerCase().includes(query.toLowerCase()));
  const completion = Math.round(MADD_STAGES.reduce((total, stage) => total + (checked[stage.id] ? 1 : 0), 0) / MADD_STAGES.length * 100);

  function updateDocuments(next: MaddDocument[]) { setDocuments(next); saveMaddDocuments(next); }
  function updatePrompts(next: MaddPrompt[]) { setPrompts(next); saveMaddPrompts(next); }
  function toggleStage(id: string) {
    setChecked(current => { const next = { ...current, [id]: !current[id] }; saveToStorage("madd_checklist_v1", next); return next; });
  }
  function createDocument(type: "markdown" | "html") {
    const document: MaddDocument = { id: crypto.randomUUID(), name: type === "markdown" ? "Nuevo_documento.md" : "Nueva_guia.html", description: "", category: "General", type, content: type === "markdown" ? "# Nuevo documento\n\nEscribe aquí la metodología o guía." : "<!doctype html><html><meta charset=\"utf-8\"><body><h1>Nueva guía</h1></body></html>", version: 1, current: true, updatedAt: new Date().toISOString(), history: [] };
    updateDocuments([document, ...documents]); setEditingDoc(document); setActiveDoc(null);
  }
  async function importDocument(file: File) {
    const type = file.name.toLowerCase().endsWith(".html") || file.name.toLowerCase().endsWith(".htm") ? "html" : file.name.toLowerCase().endsWith(".md") || file.name.toLowerCase().endsWith(".markdown") ? "markdown" : null;
    if (!type) { setError("Admite archivos .md, .markdown y .html."); return; }
    if (file.size > 1_500_000) { setError("El archivo supera el límite de 1,5 MB para almacenamiento local."); return; }
    const content = await file.text();
    const old = documents.find(doc => doc.name.toLowerCase() === file.name.toLowerCase());
    const document: MaddDocument = old ? { ...old, content, type, current: true, version: old.version + 1, updatedAt: new Date().toISOString(), history: [...old.history, { version: old.version, content: old.content, updatedAt: old.updatedAt }] } : { id: crypto.randomUUID(), name: file.name, description: "", category: "Importado", type, content, version: 1, current: true, updatedAt: new Date().toISOString(), history: [] };
    updateDocuments(old ? documents.map(item => item.id === old.id ? document : item) : [document, ...documents]); setError(""); if (type === "html") setActiveDoc(document); else setEditingDoc(document);
  }
  function saveDocument() {
    if (!editingDoc || !editingDoc.name.trim()) return;
    const old = documents.find(doc => doc.id === editingDoc.id);
    const contentChanged = Boolean(old && old.content !== editingDoc.content);
    const saved = { ...editingDoc, version: old ? old.version + (contentChanged ? 1 : 0) : 1, updatedAt: new Date().toISOString(), history: old ? [...old.history, ...(contentChanged ? [{ version: old.version, content: old.content, updatedAt: old.updatedAt }] : [])] : [] };
    updateDocuments(documents.map(doc => doc.id === saved.id ? saved : doc)); setEditingDoc(null);
  }
  function downloadDocument(doc: MaddDocument) {
    const url = URL.createObjectURL(new Blob([doc.content], { type: doc.type === "html" ? "text/html" : "text/markdown" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = doc.name; anchor.click(); URL.revokeObjectURL(url);
  }
  async function askMadd() {
    if (!question.trim()) return;
    const knowledge = markdownDocs.filter(doc => !selectedDocument || doc.id === selectedDocument);
    if (!knowledge.length) { setError("Sube o crea un documento Markdown MADD y márcalo vigente para que el agente pueda responder con esa fuente."); return; }
    setBusy(true); setError(""); setAnswer("");
    try {
      const context = knowledge.map(doc => `FUENTE ${doc.name} · versión ${doc.version}\n${doc.content.slice(0, 18000)}`).join("\n\n---\n\n");
      const result = await crmAI(`Eres el Asistente de Metodología MADD. Responde usando principalmente los documentos vigentes incluidos abajo. Ayuda a decidir etapa actual, pasos obligatorios, documentos pendientes, omisiones y siguiente acción. Puedes preparar prompts. No declares tareas o etapas completadas sin evidencia o confirmación expresa del usuario. Separa requisitos documentados de recomendaciones. Al final indica las fuentes y versiones consultadas.\n\nDOCUMENTOS VIGENTES:\n${context}\n\nCONSULTA:\n${question.trim()}`);
      setAnswer(result);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "No se pudo consultar la IA configurada."); }
    finally { setBusy(false); }
  }
  function addPrompt() { setPromptDraft({ id: crypto.randomUUID(), name: "Nuevo prompt", stageId: MADD_STAGES[0]!.id, content: "Describe aquí la tarea, contexto y condiciones de verificación.", documentIds: [] }); }

  return <main className="mx-auto max-w-6xl space-y-4 p-4 pb-24 md:p-6">
    <header className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-start gap-3"><span className="rounded-xl border border-indigo-200 bg-indigo-50 p-2.5 text-indigo-700"><BookOpenCheck className="h-5 w-5" /></span><div><h1 className="text-xl font-bold">Metodología de Desarrollo MADD</h1><p className="mt-1 max-w-2xl text-sm text-slate-600">Consulta el proceso antes de iniciar un desarrollo. Conserva la guía y el checklist para mantener continuidad entre agentes.</p></div></div><a href="/developments" className="rounded-lg border px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Volver a Desarrollos</a></header>
    <nav className="flex flex-wrap gap-1 border-b">{panels.map(item => <button key={item.id} onClick={() => setPane(item.id)} className={`rounded-t-lg px-3 py-2 text-xs font-semibold ${pane === item.id ? "border border-b-white bg-white text-indigo-700" : "text-slate-500 hover:bg-slate-50"}`}>{item.label}</button>)}</nav>

    {pane === "guide" && <>
      <div className="flex flex-wrap gap-2"><button onClick={() => { const doc = documents.find(item => item.name === "MADD_Guia_Visual.html") || documents.find(item => item.type === "html"); if (doc) setActiveDoc(doc); else setError("La guía visual no está disponible todavía."); }} className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-3 py-2 text-xs font-semibold text-white"><BookOpenCheck className="h-4 w-4" />Abrir zona de estudio MADD</button><a href="/madd/MADD_Backend_Guia_Visual.html" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold"><ExternalLink className="h-3.5 w-3.5" />Abrir guía Backend en pestaña</a><button onClick={() => { const doc = documents.find(item => item.name === "MADD_Backend_Guia_Visual.html"); if (doc) setActiveDoc(doc); else setError("No se encontró la guía visual de backend."); }} className="rounded-lg border px-3 py-2 text-xs font-semibold">Vista rápida Backend</button><button onClick={() => setPane("assistant")} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold"><Bot className="h-4 w-4" />Hablar con el agente</button></div>
      <section className="rounded-xl border bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-bold">Checklist manual MADD</h2><p className="mt-1 text-xs text-slate-600">Marca cada etapa solo cuando hayas verificado su criterio de aprobación. El agente no marca etapas por ti.</p></div><span className="text-sm font-bold text-indigo-700">{completion}%</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-indigo-600" style={{ width: `${completion}%` }} /></div></section>
      <div className="grid gap-3 lg:grid-cols-2">{MADD_STAGES.map((stage, index) => <article key={stage.id} className={`rounded-xl border bg-white p-4 ${checked[stage.id] ? "border-emerald-200" : "border-slate-200"}`}><div className="flex items-start gap-3"><input type="checkbox" checked={Boolean(checked[stage.id])} onChange={() => toggleStage(stage.id)} aria-label={`Marcar etapa ${stage.title}`} className="mt-1 h-4 w-4 accent-indigo-600" /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="text-[10px] font-bold uppercase tracking-wide text-indigo-600">Etapa {index + 1}</span><h2 className="text-sm font-bold">{stage.title}</h2></div><p className="mt-1 text-xs text-slate-600">{stage.description}</p><div className="mt-3 grid gap-3 sm:grid-cols-2"><div><h3 className="text-[10px] font-bold uppercase text-slate-500">Objetivos</h3><ul className="mt-1 list-inside list-disc text-xs">{stage.objectives.map(item => <li key={item}>{item}</li>)}</ul></div><div><h3 className="text-[10px] font-bold uppercase text-slate-500">Pasos</h3><ul className="mt-1 list-inside list-disc text-xs">{stage.steps.map(item => <li key={item}>{item}</li>)}</ul></div><div><h3 className="text-[10px] font-bold uppercase text-slate-500">Herramientas y documentos</h3><p className="mt-1 text-xs">{stage.tools.join(" · ")}</p><p className="mt-1 text-xs text-slate-500">{stage.documents.join(" · ")}</p></div><div><h3 className="text-[10px] font-bold uppercase text-slate-500">Criterio de aprobación</h3><p className="mt-1 text-xs">{stage.approval}</p></div></div></div><Check className={`h-4 w-4 ${checked[stage.id] ? "text-emerald-600" : "text-slate-200"}`} /></div></article>)}</div>
    </>}

    {pane === "documents" && <section className="space-y-3 rounded-xl border bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-sm font-bold">Biblioteca MADD</h2><p className="mt-1 text-xs text-slate-600">Carga el Markdown oficial que servirá como fuente vigente del asistente. HTML se abre aislado dentro del CRM.</p></div><div className="flex flex-wrap gap-2"><label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold"><Upload className="h-3.5 w-3.5" />Subir .md / .html<input type="file" accept=".md,.markdown,.html,.htm,text/markdown,text/html" className="hidden" onChange={e => { const file = e.target.files?.[0]; if (file) void importDocument(file); e.currentTarget.value = ""; }} /></label><button onClick={() => createDocument("markdown")} className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-3 py-2 text-xs font-semibold text-white"><FilePlus2 className="h-3.5 w-3.5" />Nuevo Markdown</button><button onClick={() => createDocument("html")} className="rounded-lg border px-3 py-2 text-xs font-semibold">Nuevo HTML</button></div></div>
      {error && <p role="alert" className="rounded bg-amber-50 p-2 text-xs text-amber-800">{error}</p>}
      <label className="relative block"><Search className="absolute left-2 top-2.5 h-3.5 w-3.5 text-slate-400" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar documentos, descripción o categoría" className="w-full rounded-lg border py-2 pl-8 pr-3 text-xs" /></label>
      <div className="space-y-2">{filteredDocs.map(doc => <article key={doc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><strong className="text-xs">{doc.name}</strong><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px]">{doc.category}</span><span className="text-[10px] text-slate-500">v{doc.version}{doc.current ? " · vigente" : ""}</span></div><p className="mt-1 text-xs text-slate-500">{doc.description || "Sin descripción"}</p></div><div className="flex gap-1"><button onClick={() => doc.type === "html" ? setActiveDoc(doc) : setEditingDoc(doc)} className="rounded border px-2.5 py-1.5 text-xs">{doc.type === "html" ? "Visualizar" : "Editar / leer"}</button><button onClick={() => downloadDocument(doc)} className="rounded border p-1.5" title="Descargar original"><Download className="h-3.5 w-3.5" /></button></div><details className="w-full text-[11px] text-slate-500"><summary className="cursor-pointer">Historial de versiones ({doc.history.length})</summary><div className="mt-2 space-y-1">{[...doc.history].reverse().map(version => <div key={`${doc.id}-${version.version}`} className="flex items-center justify-between rounded bg-slate-50 p-2">v{version.version} · {new Date(version.updatedAt).toLocaleString()}<button className="underline" onClick={() => { setEditingDoc({ ...doc, content: version.content }); }}>Restaurar en editor</button></div>)}</div></details></article>)}</div>
    </section>}

    {pane === "assistant" && <section className="mx-auto max-w-3xl rounded-xl border bg-white p-4"><div className="mb-3 flex items-center gap-2"><Bot className="h-5 w-5 text-indigo-700" /><div><h2 className="text-sm font-bold">Asistente de Metodología MADD</h2><p className="text-xs text-slate-600">Recupera documentos Markdown vigentes seleccionados; cita documento y versión.</p></div></div><label className="mb-3 block text-xs font-medium">Fuente de conocimiento<select value={selectedDocument} onChange={e => setSelectedDocument(e.target.value)} className="mt-1 w-full rounded-lg border p-2"><option value="">Todos los Markdown vigentes ({markdownDocs.length})</option>{markdownDocs.map(doc => <option key={doc.id} value={doc.id}>{doc.name} · v{doc.version}</option>)}</select></label>{markdownDocs.length === 0 && <p className="mb-3 rounded bg-amber-50 p-2 text-xs text-amber-800">Aún no hay metodología Markdown vigente. Cárgala en Biblioteca para activar respuestas basadas en tu método.</p>}<textarea value={question} onChange={e => setQuestion(e.target.value)} placeholder="¿En qué etapa está el proyecto? ¿Qué documentos faltan? Prepara un prompt para el agente frontend…" rows={4} className="w-full rounded-lg border p-3 text-sm" /><button onClick={() => void askMadd()} disabled={busy || !question.trim()} className="mt-2 inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"><MessageCircle className="h-4 w-4" />{busy ? "Consultando…" : "Consultar metodología"}</button>{error && <p role="alert" className="mt-3 text-xs text-red-700">{error}</p>}{answer && <article className="mt-4 whitespace-pre-wrap rounded-lg border bg-slate-50 p-4 text-sm">{answer}<p className="mt-3 border-t pt-2 text-[10px] text-slate-500">Las etapas se mantienen manuales. Verifica la evidencia antes de marcar una como completada.</p></article>}</section>}

    {pane === "prompts" && <section className="space-y-3 rounded-xl border bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-sm font-bold">Biblioteca de prompts</h2><p className="mt-1 text-xs text-slate-600">Prompts vinculados a las etapas. Copia, personaliza y adjunta instrucciones MADD.</p></div><button onClick={addPrompt} className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-3 py-2 text-xs font-semibold text-white"><Plus className="h-3.5 w-3.5" />Nuevo prompt</button></div><input value={promptSearch} onChange={e => setPromptSearch(e.target.value)} placeholder="Buscar prompt" className="w-full rounded-lg border px-3 py-2 text-xs" /><div className="grid gap-2 md:grid-cols-2">{prompts.filter(prompt => prompt.name.toLowerCase().includes(promptSearch.toLowerCase())).map(prompt => <article key={prompt.id} className="rounded-lg border p-3"><div className="flex items-start justify-between gap-2"><div><strong className="text-xs">{prompt.name}</strong><p className="text-[10px] text-slate-500">{MADD_STAGES.find(stage => stage.id === prompt.stageId)?.title}</p></div><div className="flex gap-1"><button onClick={async () => { await navigator.clipboard.writeText(prompt.content); setCopied(true); setTimeout(() => setCopied(false), 1200); }} title="Copiar" className="rounded border p-1.5"><Copy className="h-3.5 w-3.5" /></button><button onClick={() => setPromptDraft(prompt)} className="rounded border px-2 py-1 text-[10px]">Editar</button></div></div><p className="mt-2 line-clamp-3 whitespace-pre-wrap text-[11px] text-slate-600">{prompt.content}</p></article>)}</div>{copied && <span className="text-xs text-emerald-700">Copiado</span>}</section>}

    {editingDoc && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-3"><section className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border bg-white"><header className="flex items-center justify-between border-b p-3"><strong className="text-sm">Editar documento</strong><button onClick={() => setEditingDoc(null)} aria-label="Cerrar"><X className="h-4 w-4" /></button></header><div className="grid gap-2 border-b p-3 sm:grid-cols-3"><input value={editingDoc.name} onChange={e => setEditingDoc({ ...editingDoc, name: e.target.value })} aria-label="Nombre" className="rounded border px-2 py-1.5 text-xs" /><input value={editingDoc.description} onChange={e => setEditingDoc({ ...editingDoc, description: e.target.value })} placeholder="Descripción" className="rounded border px-2 py-1.5 text-xs" /><input value={editingDoc.category} onChange={e => setEditingDoc({ ...editingDoc, category: e.target.value })} placeholder="Categoría" className="rounded border px-2 py-1.5 text-xs" /></div><div className="grid min-h-0 flex-1 md:grid-cols-2"><textarea value={editingDoc.content} onChange={e => setEditingDoc({ ...editingDoc, content: e.target.value })} className="min-h-[45dvh] resize-none border-b p-3 font-mono text-xs md:border-b-0 md:border-r" aria-label="Contenido del documento" />{editingDoc.type === "markdown" ? <article className="prose max-w-none overflow-auto p-4 text-sm [&_h1]:text-xl [&_h2]:mt-4 [&_h2]:text-lg [&_p]:my-1" dangerouslySetInnerHTML={{ __html: markdownHtml(editingDoc.content) }} /> : <iframe title="Vista previa HTML" sandbox="allow-scripts allow-forms" srcDoc={editingDoc.content} className="min-h-[45dvh] w-full bg-white" />}</div><footer className="flex justify-between border-t p-3"><span className="self-center text-[10px] text-slate-500">Se conserva historial al cambiar el contenido.</span><button onClick={saveDocument} className="inline-flex items-center gap-1 rounded bg-indigo-700 px-3 py-2 text-xs font-semibold text-white"><Save className="h-3.5 w-3.5" />Guardar</button></footer></section></div>}
    {activeDoc && <div className={`fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 ${fullScreen ? "p-0" : "p-3"}`}><section className="flex h-full max-h-[96dvh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border bg-white"><header className="flex items-center justify-between border-b px-3 py-2"><div><strong className="text-xs">{activeDoc.name}</strong><p className="text-[10px] text-slate-500">Vista aislada · sandbox sin acceso al CRM</p></div><div className="flex gap-1">{activeDoc.name === "MADD_Backend_Guia_Visual.html" && <a href="/madd/MADD_Backend_Guia_Visual.html" target="_blank" rel="noreferrer" className="rounded border px-2 py-1 text-[10px] font-medium">Abrir página completa</a>}<button onClick={() => setFullScreen(!fullScreen)} className="rounded border p-1.5" title="Pantalla completa"><Maximize2 className="h-3.5 w-3.5" /></button><button onClick={() => downloadDocument(activeDoc)} className="rounded border p-1.5" title="Descargar"><Download className="h-3.5 w-3.5" /></button><button onClick={() => { setActiveDoc(null); setFullScreen(false); }} className="rounded border p-1.5" title="Cerrar"><X className="h-3.5 w-3.5" /></button></div></header><iframe title={activeDoc.name} sandbox="allow-scripts allow-forms allow-top-navigation-by-user-activation" srcDoc={activeDoc.content} className="min-h-0 w-full flex-1 bg-white" /></section></div>}
    {promptDraft && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 p-3"><section className="w-full max-w-2xl rounded-xl border bg-white p-4"><div className="mb-3 flex justify-between"><h2 className="text-sm font-bold">Editar prompt</h2><button onClick={() => setPromptDraft(null)}><X className="h-4 w-4" /></button></div><input value={promptDraft.name} onChange={e => setPromptDraft({ ...promptDraft, name: e.target.value })} className="mb-2 w-full rounded border p-2 text-xs" /><select value={promptDraft.stageId} onChange={e => setPromptDraft({ ...promptDraft, stageId: e.target.value })} className="mb-2 w-full rounded border p-2 text-xs">{MADD_STAGES.map(stage => <option key={stage.id} value={stage.id}>{stage.title}</option>)}</select><textarea value={promptDraft.content} onChange={e => setPromptDraft({ ...promptDraft, content: e.target.value })} rows={12} className="w-full rounded border p-3 font-mono text-xs" /><div className="mt-3 flex justify-end gap-2"><button onClick={() => setPromptDraft(null)} className="rounded border px-3 py-2 text-xs">Cancelar</button><button onClick={() => { updatePrompts(prompts.some(item => item.id === promptDraft.id) ? prompts.map(item => item.id === promptDraft.id ? promptDraft : item) : [promptDraft, ...prompts]); setPromptDraft(null); }} className="rounded bg-indigo-700 px-3 py-2 text-xs font-semibold text-white">Guardar prompt</button></div></section></div>}
  </main>;
}
