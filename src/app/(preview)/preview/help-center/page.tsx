"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Edit2,
  Eye,
  Plus,
  Search,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import { generateId } from "@/lib/local-storage";
import {
  appendAuditLog,
  loadHelpArticles,
  saveHelpArticles,
  type HelpArticle,
} from "@/lib/support-store";

export default function HelpCenterPage() {
  const [articles, setArticles] = useState<HelpArticle[]>([]);
  const [mode, setMode] = useState<"portal" | "admin">("portal");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [lang, setLang] = useState<"all" | "es" | "en">("all");
  const [reading, setReading] = useState<HelpArticle | null>(null);
  const [editing, setEditing] = useState<HelpArticle | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({
    title: "",
    category: "General",
    language: "es" as "es" | "en",
    content: "",
    published: true,
  });

  useEffect(() => {
    setArticles(loadHelpArticles());
  }, []);

  function save(next: HelpArticle[]) {
    setArticles(next);
    saveHelpArticles(next);
  }

  function openArticle(article: HelpArticle) {
    const next = articles.map((a) => (a.id === article.id ? { ...a, views: (a.views || 0) + 1 } : a));
    save(next);
    setReading({ ...article, views: (article.views || 0) + 1 });
  }

  function voteHelpful(articleId: string, helpful: boolean) {
    const next = articles.map((a) =>
      a.id === articleId
        ? {
            ...a,
            helpfulYes: helpful ? a.helpfulYes + 1 : a.helpfulYes,
            helpfulNo: !helpful ? a.helpfulNo + 1 : a.helpfulNo,
          }
        : a
    );
    save(next);
    const updated = next.find((a) => a.id === articleId);
    if (updated) setReading(updated);
  }

  function createArticle() {
    if (!form.title.trim() || !form.content.trim()) return;
    const slug = form.title
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const art: HelpArticle = {
      id: generateId(),
      title: form.title.trim(),
      slug: slug || generateId(),
      category: form.category.trim() || "General",
      content: form.content.trim(),
      language: form.language,
      published: form.published,
      views: 0,
      helpfulYes: 0,
      helpfulNo: 0,
      updatedAt: new Date().toISOString(),
    };
    save([art, ...articles]);
    appendAuditLog({
      type: "support",
      user: "Demo User",
      action: "Artículo de ayuda creado",
      detail: `${art.title} (${art.language.toUpperCase()})`,
      target: "Centro de Ayuda",
      status: "success",
    });
    setForm({ title: "", category: "General", language: "es", content: "", published: true });
    setShowNew(false);
  }

  function saveEdit() {
    if (!editing || !editing.title.trim()) return;
    const next = articles.map((a) =>
      a.id === editing.id ? { ...editing, updatedAt: new Date().toISOString() } : a
    );
    save(next);
    appendAuditLog({
      type: "support",
      user: "Demo User",
      action: "Artículo de ayuda actualizado",
      detail: editing.title,
      target: "Centro de Ayuda",
      status: "info",
    });
    setEditing(null);
  }

  function removeArticle(id: string) {
    const target = articles.find((a) => a.id === id);
    save(articles.filter((a) => a.id !== id));
    if (reading?.id === id) setReading(null);
    if (target) {
      appendAuditLog({
        type: "support",
        user: "Demo User",
        action: "Artículo de ayuda eliminado",
        detail: target.title,
        target: "Centro de Ayuda",
        status: "info",
      });
    }
  }

  const categories = Array.from(new Set(articles.map((a) => a.category)));
  const visible = articles.filter((a) => {
    if (mode === "portal" && !a.published) return false;
    if (category !== "all" && a.category !== category) return false;
    if (lang !== "all" && a.language !== lang) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q) || a.category.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <BookOpen className="h-6 w-6 text-brand" />Centro de Ayuda
            </h1>
            <p className="text-sm text-muted-foreground">
              Base de conocimiento multilingüe. Los artículos publicados alimentan automáticamente al Copiloto IA en la{" "}
              <Link href="/preview/inbox" className="text-brand hover:underline">Bandeja Unificada</Link>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => { setMode("portal"); setReading(null); }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${mode === "portal" ? "bg-brand text-white" : "border hover:bg-muted"}`}
            >
              Vista cliente
            </button>
            <button
              onClick={() => { setMode("admin"); setReading(null); }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${mode === "admin" ? "bg-brand text-white" : "border hover:bg-muted"}`}
            >
              Administrar ({articles.length})
            </button>
            {mode === "admin" && (
              <button onClick={() => setShowNew(true)} className="flex items-center gap-1 rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover">
                <Plus className="h-3.5 w-3.5" />Nuevo
              </button>
            )}
          </div>
        </div>

        {/* Buscador y filtros */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar guías o preguntas frecuentes..."
              className="w-full rounded-md border bg-background py-2 pl-9 pr-3 text-sm focus:border-brand focus:outline-none"
            />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="all">Todas las categorías</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={lang} onChange={(e) => setLang(e.target.value as "all" | "es" | "en")} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="all">ES + EN</option>
            <option value="es">Español</option>
            <option value="en">English</option>
          </select>
        </div>

        {/* Formulario nuevo artículo */}
        {showNew && (
          <div className="rounded-lg border bg-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm">Nuevo artículo</h2>
              <button onClick={() => setShowNew(false)} className="rounded p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Título del artículo *" className="w-full rounded border bg-background px-3 py-2 text-sm" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Categoría" className="rounded border bg-background px-3 py-2 text-sm" />
              <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value as "es" | "en" })} className="rounded border bg-background px-3 py-2 text-sm">
                <option value="es">Español</option>
                <option value="en">English</option>
              </select>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} />
                Publicado
              </label>
            </div>
            <textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} rows={5} placeholder="Contenido de la guía..." className="w-full rounded border bg-background px-3 py-2 text-sm" />
            <div className="flex gap-2">
              <button onClick={createArticle} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover">Guardar artículo</button>
              <button onClick={() => setShowNew(false)} className="rounded-md border px-4 py-2 text-sm hover:bg-muted">Cancelar</button>
            </div>
          </div>
        )}

        {/* Lector de artículo */}
        {reading ? (
          <div className="rounded-lg border bg-card p-6 space-y-4">
            <button onClick={() => setReading(null)} className="text-xs text-brand hover:underline">
              &lt;- Volver a artículos
            </button>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="rounded bg-muted px-2 py-0.5">{reading.category}</span>
              <span className="rounded bg-muted px-2 py-0.5 uppercase">{reading.language}</span>
              <span className="flex items-center gap-1"><Eye className="h-3.5 w-3.5" />{reading.views} vistas</span>
            </div>
            <h2 className="text-xl font-bold">{reading.title}</h2>
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{reading.content}</p>
            <div className="border-t pt-4 flex flex-wrap items-center gap-3">
              <span className="text-xs text-muted-foreground">¿Te fue útil este artículo?</span>
              <button onClick={() => voteHelpful(reading.id, true)} className="flex items-center gap-1 rounded border px-3 py-1 text-xs hover:bg-emerald-50 hover:text-emerald-700">
                <ThumbsUp className="h-3.5 w-3.5" />Sí ({reading.helpfulYes})
              </button>
              <button onClick={() => voteHelpful(reading.id, false)} className="flex items-center gap-1 rounded border px-3 py-1 text-xs hover:bg-red-50 hover:text-red-700">
                <ThumbsDown className="h-3.5 w-3.5" />No ({reading.helpfulNo})
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {visible.length === 0 ? (
              <div className="md:col-span-2 rounded-lg border bg-card p-10 text-center text-sm text-muted-foreground">
                No se encontraron artículos para esta búsqueda.
              </div>
            ) : (
              visible.map((art) => (
                <div key={art.id} className="rounded-lg border bg-card p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-muted px-2 py-0.5 text-[11px]">{art.category}</span>
                        <span className="rounded border px-1.5 py-0.5 text-[10px] uppercase">{art.language}</span>
                        {!art.published && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">Borrador</span>}
                      </div>
                      {mode === "admin" && (
                        <div className="flex gap-1">
                          <button onClick={() => setEditing(art)} className="rounded p-1 hover:bg-muted text-muted-foreground" aria-label="Editar"><Edit2 className="h-3.5 w-3.5" /></button>
                          <button onClick={() => removeArticle(art.id)} className="rounded p-1 hover:bg-red-50 text-muted-foreground hover:text-red-600" aria-label="Eliminar"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      )}
                    </div>
                    <h3 className="font-semibold text-sm">{art.title}</h3>
                    <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{art.content}</p>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t">
                    <span>{art.views} vistas · {art.helpfulYes} útil</span>
                    <button onClick={() => openArticle(art)} className="font-medium text-brand hover:underline">
                      Leer guía
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Modal edición */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setEditing(null)}>
          <div className="w-full max-w-lg rounded-lg border bg-card p-5 space-y-3 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold">Editar artículo</h3>
            <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} className="w-full rounded border bg-background px-3 py-2 text-sm" />
            <div className="grid grid-cols-3 gap-2">
              <input value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })} className="rounded border bg-background px-2 py-1.5 text-sm" />
              <select value={editing.language} onChange={(e) => setEditing({ ...editing, language: e.target.value as "es" | "en" })} className="rounded border bg-background px-2 py-1.5 text-sm">
                <option value="es">ES</option>
                <option value="en">EN</option>
              </select>
              <label className="flex items-center gap-1.5 text-xs">
                <input type="checkbox" checked={editing.published} onChange={(e) => setEditing({ ...editing, published: e.target.checked })} />
                Publicado
              </label>
            </div>
            <textarea value={editing.content} onChange={(e) => setEditing({ ...editing, content: e.target.value })} rows={6} className="w-full rounded border bg-background px-3 py-2 text-sm" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setEditing(null)} className="rounded border px-4 py-1.5 text-sm hover:bg-muted">Cancelar</button>
              <button onClick={saveEdit} className="rounded bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-hover">Guardar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
