"use client";

import { useState } from "react";
import { ExternalLink, Plus, X } from "lucide-react";
import type { DevelopmentCompetitor } from "@/lib/developments-store";
import { generateId } from "@/lib/local-storage";

interface CompetitorsEditorProps {
  items: DevelopmentCompetitor[];
  onChange: (next: DevelopmentCompetitor[]) => void;
}

function safeUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  const withProto = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    return new URL(withProto).toString();
  } catch {
    return null;
  }
}

/** Competencia: nombre, enlace y una nota (qué hacen / precio / en qué soy distinto). */
export function CompetitorsEditor({ items, onChange }: CompetitorsEditorProps) {
  const [name, setName] = useState("");

  const patch = (id: string, changes: Partial<DevelopmentCompetitor>) =>
    onChange(items.map((c) => (c.id === id ? { ...c, ...changes } : c)));

  const add = () => {
    const n = name.trim();
    if (!n) return;
    onChange([...items, { id: `cmp_${generateId()}`, name: n, url: "", notes: "" }]);
    setName("");
  };

  return (
    <div className="space-y-2">
      {items.length === 0 && (
        <p className="text-[11px] text-slate-400">
          Anota quién ya hace algo parecido: qué ofrecen, cuánto cobran y en qué te diferencias.
        </p>
      )}

      {items.map((c) => {
        const link = safeUrl(c.url);
        return (
          <div key={c.id} className="space-y-1.5 rounded-lg border border-rose-100 bg-rose-50/40 p-2">
            <div className="flex items-center gap-1">
              <input
                value={c.name}
                onChange={(e) => patch(c.id, { name: e.target.value })}
                aria-label="Nombre del competidor"
                placeholder="Nombre"
                className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1.5 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-slate-300 focus:bg-white"
              />
              {link && (
                <a
                  href={link}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Abrir ${c.name}`}
                  className="flex h-8 min-h-0 w-8 shrink-0 items-center justify-center rounded text-sky-600 hover:bg-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={() => onChange(items.filter((x) => x.id !== c.id))}
                aria-label="Eliminar competidor"
                className="flex h-8 min-h-0 w-8 shrink-0 items-center justify-center rounded text-slate-400 hover:text-rose-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <input
              value={c.url}
              onChange={(e) => patch(c.id, { url: e.target.value })}
              placeholder="Sitio web (https://...)"
              aria-label="Sitio del competidor"
              className="w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
            />
            <textarea
              rows={2}
              value={c.notes}
              onChange={(e) => patch(c.id, { notes: e.target.value })}
              placeholder="Qué hacen, precio, y en qué soy distinto..."
              aria-label="Notas del competidor"
              className="w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
            />
          </div>
        );
      })}

      <div className="flex gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder="Nombre del competidor..."
          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-slate-400"
        />
        <button
          type="button"
          onClick={add}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Agregar
        </button>
      </div>
    </div>
  );
}
