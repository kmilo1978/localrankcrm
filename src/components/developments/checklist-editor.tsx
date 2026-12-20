"use client";

import { useState } from "react";
import { CalendarDays, Check, Plus, X } from "lucide-react";
import { type DevelopmentAction, parseDay, todayDayMs } from "@/lib/developments-store";
import { generateId } from "@/lib/local-storage";
import { cn } from "@/lib/utils";

interface ChecklistEditorProps {
  items: DevelopmentAction[];
  onChange: (next: DevelopmentAction[]) => void;
  placeholder?: string;
  emptyHint?: string;
  /** Permite poner una fecha máxima a cada paso (alimenta el timeline). */
  withDueDate?: boolean;
  tone?: "emerald" | "indigo";
}

/**
 * Checklist totalmente editable: marcar, renombrar, poner fecha límite, borrar y agregar.
 * Es controlado (items/onChange) para usarse igual en el formulario y en la tarjeta.
 */
export function ChecklistEditor({
  items,
  onChange,
  placeholder = "Nuevo paso...",
  emptyHint,
  withDueDate = false,
  tone = "emerald",
}: ChecklistEditorProps) {
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  const today = todayDayMs();

  const patch = (id: string, changes: Partial<DevelopmentAction>) =>
    onChange(items.map((a) => (a.id === id ? { ...a, ...changes } : a)));

  const toggle = (a: DevelopmentAction) =>
    patch(a.id, { done: !a.done, doneAt: !a.done ? new Date().toISOString() : undefined });

  const add = () => {
    const title = text.trim();
    if (!title) return;
    onChange([
      ...items,
      {
        id: `act_${generateId()}`,
        title,
        done: false,
        ...(withDueDate && due ? { dueDate: due } : {}),
      },
    ]);
    setText("");
    setDue("");
  };

  // Enter dentro de un <form> enviaría el formulario completo: aquí solo agrega el paso.
  const onEnter = (e: React.KeyboardEvent, action: () => void) => {
    if (e.key === "Enter") {
      e.preventDefault();
      action();
    }
  };

  const checked = tone === "emerald" ? "border-emerald-500 bg-emerald-500" : "border-indigo-400 bg-indigo-400";

  return (
    <div className="space-y-1.5">
      {items.length === 0 && emptyHint && (
        <p className="text-[11px] text-slate-400">{emptyHint}</p>
      )}

      {items.map((a) => {
        const dueMs = parseDay(a.dueDate);
        const overdue = !a.done && dueMs !== null && dueMs < today;
        return (
          <div
            key={a.id}
            className="rounded-lg border border-slate-100 bg-slate-50 px-1.5 py-1"
          >
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => toggle(a)}
                aria-label={a.done ? "Marcar como pendiente" : "Marcar como hecho"}
                aria-pressed={a.done}
                className="flex h-8 min-h-0 w-8 shrink-0 items-center justify-center"
              >
                <span
                  className={cn(
                    "flex h-4 w-4 items-center justify-center rounded border text-white",
                    a.done ? checked : "border-slate-300 bg-white"
                  )}
                >
                  {a.done && <Check className="h-3 w-3" />}
                </span>
              </button>
              <input
                value={a.title}
                onChange={(e) => patch(a.id, { title: e.target.value })}
                onBlur={() => {
                  // Un paso sin texto no tiene sentido: se elimina al salir del campo.
                  if (!a.title.trim()) onChange(items.filter((x) => x.id !== a.id));
                }}
                aria-label="Texto del paso"
                className={cn(
                  "min-w-0 flex-1 bg-transparent py-1 text-xs outline-none focus:rounded focus:bg-white focus:ring-1 focus:ring-slate-300",
                  a.done && "text-slate-400 line-through"
                )}
              />
              <button
                type="button"
                onClick={() => onChange(items.filter((x) => x.id !== a.id))}
                aria-label="Eliminar paso"
                className="flex h-8 min-h-0 w-8 shrink-0 items-center justify-center rounded text-slate-400 hover:text-rose-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {withDueDate && (
              <div className="flex items-center gap-1.5 pb-1 pl-9 pr-1">
                <CalendarDays
                  className={cn("h-3.5 w-3.5 shrink-0", overdue ? "text-rose-500" : "text-slate-400")}
                />
                <input
                  type="date"
                  value={a.dueDate || ""}
                  onChange={(e) => patch(a.id, { dueDate: e.target.value || undefined })}
                  aria-label="Fecha máxima del paso"
                  className={cn(
                    "min-w-0 rounded border bg-white px-1.5 py-0.5 text-[11px]",
                    overdue ? "border-rose-200 text-rose-600" : "border-slate-200 text-slate-600"
                  )}
                />
                {overdue && <span className="text-[10px] font-semibold text-rose-600">vencido</span>}
              </div>
            )}
          </div>
        );
      })}

      <div className="flex gap-2 pt-0.5">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => onEnter(e, add)}
          placeholder={placeholder}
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
      {withDueDate && (
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <CalendarDays className="h-3.5 w-3.5 shrink-0" />
          <span className="shrink-0">Fecha máxima (opcional)</span>
          <input
            type="date"
            value={due}
            onChange={(e) => setDue(e.target.value)}
            className="min-w-0 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-600"
          />
        </div>
      )}
    </div>
  );
}
