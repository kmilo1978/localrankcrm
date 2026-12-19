"use client";

import { useState, useEffect } from "react";
import { AlertTriangle, RotateCcw, Trash2 } from "lucide-react";
import { loadFromStorage, saveToStorage } from "@/lib/local-storage";
import {
  getTrash,
  restoreFromTrash,
  permanentDelete,
  emptyTrash,
  type TrashItem,
} from "@/lib/trash";

const MODULE_KEY_MAP: Record<string, string> = {
  Contactos: "contacts",
  Notas: "notes",
  Tareas: "tasks",
  Pipeline: "pipeline_leads",
  Oportunidades: "opportunities",
  Checklists: "checklists_v2",
  Radar: "radar_clips",
  Suscripciones: "subscriptions",
  Recordatorios: "reminders_v2",
  Compañías: "companies",
  Propuestas: "proposals",
  Proyectos: "projects_v3",
  "Tarjetas digitales": "digital_cards",
  "Códigos QR": "dynamic_qr_codes",
  "Tarjetas NFC": "nfc_cards",
  Eventos: "networking_events",
};

export default function TrashPage() {
  const [items, setItems] = useState<TrashItem[]>([]);
  const [toast, setToast] = useState("");
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<TrashItem | null>(null);

  useEffect(() => {
    setItems(getTrash());
  }, []);

  function reload() {
    setItems(getTrash());
  }

  function notify(m: string) {
    setToast(m);
    setTimeout(() => setToast(""), 2800);
  }

  function handleRestore(id: string) {
    const item = restoreFromTrash(id);
    if (!item) return;

    const storageKey = MODULE_KEY_MAP[item.module];
    if (storageKey) {
      const current = loadFromStorage<unknown[]>(storageKey, []);
      saveToStorage(storageKey, [item.data, ...current]);
    }
    reload();
    notify(`"${item.title}" recuperado en ${item.module}`);
  }

  function handleConfirmPermanentDelete() {
    if (!confirmDeleteItem) return;
    permanentDelete(confirmDeleteItem.id);
    reload();
    notify(`"${confirmDeleteItem.title}" eliminado definitivamente`);
    setConfirmDeleteItem(null);
  }

  function handleEmptyTrash() {
    emptyTrash();
    reload();
    setConfirmEmpty(false);
    notify("Papelera vaciada");
  }

  function getDaysAgo(date: string): string {
    const diff = Math.floor((Date.now() - new Date(date).getTime()) / 86400000);
    if (diff === 0) return "Hoy";
    if (diff === 1) return "Ayer";
    return `Hace ${diff} días`;
  }

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6 pb-24 md:pb-6">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <Trash2 className="h-6 w-6 text-muted-foreground" />
              Papelera
            </h1>
            <p className="text-sm text-muted-foreground">
              {items.length} elementos · Se eliminan automáticamente después de 30 días
            </p>
          </div>
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmEmpty(true)}
              className="flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" /> Vaciar papelera
            </button>
          )}
        </div>

        {items.length === 0 ? (
          <div className="rounded-lg border border-dashed py-16 text-center">
            <Trash2 className="mx-auto mb-3 h-12 w-12 text-gray-300" />
            <p className="text-sm text-muted-foreground">La papelera está vacía</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Los elementos eliminados aparecerán aquí por 30 días para recuperarlos o borrarlos definitivamente
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-2.5 rounded-lg border bg-card px-4 py-3 sm:flex-row sm:items-center sm:gap-3"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Trash2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{item.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {item.module} · {getDaysAgo(item.deletedAt)}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRestore(item.id)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-brand/30 bg-brand/5 px-3 py-1.5 text-xs font-semibold text-brand hover:bg-brand/10"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Recuperar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteItem(item)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Eliminar definitivamente
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirm single permanent delete */}
      {confirmDeleteItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setConfirmDeleteItem(null)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-white p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-red-500" />
            <h3 className="mb-1 text-sm font-bold text-slate-900">¿Eliminar definitivamente?</h3>
            <p className="mb-4 text-xs text-slate-600">
              Se borrará para siempre <strong>&ldquo;{confirmDeleteItem.title}&rdquo;</strong>. Esta acción no se puede deshacer.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteItem(null)}
                className="flex-1 rounded-md border py-2 text-sm font-medium hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmPermanentDelete}
                className="flex-1 rounded-md bg-red-600 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm empty */}
      {confirmEmpty && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setConfirmEmpty(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-white p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-red-500" />
            <h3 className="mb-1 text-sm font-bold text-slate-900">¿Vaciar papelera?</h3>
            <p className="mb-4 text-xs text-slate-600">
              Se eliminarán definitivamente {items.length} elementos. Esta acción no se puede deshacer.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmEmpty(false)}
                className="flex-1 rounded-md border py-2 text-sm font-medium hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleEmptyTrash}
                className="flex-1 rounded-md bg-red-600 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Vaciar
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-24 right-4 z-50 rounded-lg bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg md:bottom-4">
          {toast}
        </div>
      )}
    </div>
  );
}
