"use client";
import { useState, useEffect } from "react";
import { Bell, BellOff, Clock, Copy, Edit3, Plus, Repeat, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { generateId } from "@/lib/local-storage";
import { pushUndo } from "@/lib/undo-store";
import { REMINDERS_KEY, type Reminder, getDueReminders, loadReminders, saveReminders } from "@/lib/reminders";
import { playChime, unlockAudio } from "@/lib/alert-sound";

const SEED: Reminder[] = [
  { id: "rem1", title: "Llamar a TechCorp", description: "Confirmar propuesta enterprise", dateTime: "2026-07-19T10:00", repeat: "none", sound: true, active: true, dismissed: false, createdAt: "2026-07-18" },
  { id: "rem2", title: "Factura MediaGroup vence", description: "$45,000 pendiente de cobro", dateTime: "2026-07-20T09:00", repeat: "weekly", sound: true, active: true, dismissed: false, createdAt: "2026-07-17" },
  { id: "rem3", title: "Seguimiento LogiNext", description: "Enviar caso de exito", dateTime: "2026-07-21T14:00", repeat: "none", sound: false, active: true, dismissed: false, createdAt: "2026-07-16" },
];

export default function RemindersPage() {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editRem, setEditRem] = useState<Reminder | null>(null);
  const [form, setForm] = useState({ title: "", description: "", dateTime: "", repeat: "none" as Reminder["repeat"], sound: true, popup: true });
  const [toast, setToast] = useState("");
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | "unsupported">("unsupported");

  // El popup de aviso es global (components/reminder-popup.tsx) y cambia los recordatorios
  // al posponerlos o cerrarlos: aquí solo recargamos la lista cuando eso ocurre.
  useEffect(() => {
    const reload = () => setReminders(loadReminders<Reminder[]>(SEED));
    reload();
    const onChange = (e: Event) => {
      const key = (e as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || key === REMINDERS_KEY) reload();
    };
    window.addEventListener("localrank-storage", onChange);
    if (typeof Notification !== "undefined") setNotifPerm(Notification.permission);
    return () => window.removeEventListener("localrank-storage", onChange);
  }, []);

  function save(u: Reminder[]) { setReminders(u); saveReminders(u); }
  function notify(m: string) { setToast(m); setTimeout(() => setToast(""), 2500); }

  function addReminder() {
    if (!form.title.trim() || !form.dateTime) return;
    const r: Reminder = { id: generateId(), title: form.title, description: form.description, dateTime: form.dateTime, repeat: form.repeat, sound: form.sound && form.popup, active: true, dismissed: false, createdAt: new Date().toISOString().split("T")[0]!, popup: form.popup };
    save([r, ...reminders]); resetForm(); setShowForm(false); notify("Recordatorio creado");
  }

  function openEdit(r: Reminder) {
    setEditRem(r);
    setForm({ title: r.title, description: r.description, dateTime: r.dateTime, repeat: r.repeat, sound: r.sound, popup: r.popup !== false });
  }

  function handleUpdate() {
    if (!editRem) return;
    save(reminders.map(r => r.id === editRem.id ? { ...r, ...form } : r));
    setEditRem(null); resetForm(); notify("Actualizado");
  }

  function resetForm() { setForm({ title: "", description: "", dateTime: "", repeat: "none", sound: true, popup: true }); }

  // Probar el sonido también "desbloquea" el audio del navegador (necesita un toque del usuario).
  function testSound() {
    unlockAudio();
    window.setTimeout(() => { if (!playChime()) notify("El navegador aún bloquea el sonido: toca la pantalla e inténtalo otra vez"); }, 120);
  }

  async function enableNotifications() {
    if (typeof Notification === "undefined") return;
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
    notify(perm === "granted" ? "Notificaciones activadas" : "Notificaciones no permitidas");
  }
  function deleteReminder(id: string) {
    const deleted = reminders.find(r => r.id === id);
    if (deleted) {
      const snapshot = [...reminders];
      pushUndo({ label: `Recordatorio eliminado: "${deleted.title}"`, undo: () => save(snapshot) });
    }
    save(reminders.filter(r => r.id !== id));
  }
  function toggleActive(id: string) { save(reminders.map(r => r.id === id ? { ...r, active: !r.active } : r)); }
  function duplicateReminder(r: Reminder) { save([{ ...r, id: generateId(), dismissed: false }, ...reminders]); notify("Duplicado"); }

  const activeReminders = reminders.filter(r => r.active && !r.dismissed);
  const dueIds = new Set(getDueReminders(reminders).map(r => r.id));
  const inactiveReminders = reminders.filter(r => !r.active || r.dismissed);

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold flex items-center gap-2"><Bell className="h-5 w-5 text-brand" />Recordatorios</h1>
            <p className="text-xs text-muted-foreground">{activeReminders.length} activos · Se disparan automaticamente a la hora programada</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {notifPerm === "default" && <button onClick={enableNotifications} className="flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium hover:bg-gray-50"><Bell className="h-3.5 w-3.5" />Avisar con la pestaña en segundo plano</button>}
            <button onClick={() => { resetForm(); setShowForm(true); }} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-xs font-medium text-white hover:bg-brand-hover"><Plus className="h-3.5 w-3.5" />Nuevo recordatorio</button>
          </div>
        </div>

        {/* Active reminders */}
        <div className="space-y-2 mb-6">
          {activeReminders.map(r => (
            <div key={r.id} className="rounded-lg border bg-white p-4 flex items-start gap-3">
              <div className={`flex h-9 w-9 items-center justify-center rounded-lg shrink-0 ${r.sound ? "bg-amber-100" : "bg-gray-100"}`}>
                {r.sound ? <Volume2 className="h-4 w-4 text-amber-600" /> : <Bell className="h-4 w-4 text-gray-500" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-semibold break-words">{r.title}</h4>
                  {dueIds.has(r.id) && <span className="rounded-full bg-red-100 px-2 py-0.5 text-[9px] font-semibold text-red-700">Vencido</span>}
                  {r.popup === false && <span className="flex items-center gap-0.5 rounded-full bg-gray-100 px-2 py-0.5 text-[9px] text-gray-600"><BellOff className="h-2.5 w-2.5" />sin popup</span>}
                  {r.repeat !== "none" && <span className="flex items-center gap-0.5 rounded-full bg-blue-100 px-2 py-0.5 text-[9px] text-blue-700"><Repeat className="h-2.5 w-2.5" />{r.repeat}</span>}
                </div>
                {r.description && <p className="text-xs text-muted-foreground mt-0.5">{r.description}</p>}
                <div className="flex items-center gap-2 mt-1 text-[10px] text-muted-foreground">
                  <Clock className="h-3 w-3" />
                  <span>{new Date(r.dateTime).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })}</span>
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                <button onClick={() => openEdit(r)} className="rounded p-1 text-muted-foreground hover:text-brand hover:bg-gray-100"><Edit3 className="h-3.5 w-3.5" /></button>
                <button onClick={() => duplicateReminder(r)} className="rounded p-1 text-muted-foreground hover:text-brand hover:bg-gray-100"><Copy className="h-3.5 w-3.5" /></button>
                <button onClick={() => toggleActive(r.id)} className="rounded p-1 text-muted-foreground hover:text-amber-600 hover:bg-amber-50"><Bell className="h-3.5 w-3.5" /></button>
                <button onClick={() => deleteReminder(r.id)} className="rounded p-1 text-muted-foreground hover:text-red-500 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            </div>
          ))}
          {activeReminders.length === 0 && <p className="text-xs text-muted-foreground text-center py-8">No hay recordatorios activos.</p>}
        </div>

        {/* Inactive/completed */}
        {inactiveReminders.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold uppercase text-muted-foreground mb-2">Completados / Inactivos ({inactiveReminders.length})</h3>
            <div className="space-y-1">
              {inactiveReminders.map(r => (
                <div key={r.id} className="rounded border bg-gray-50 px-3 py-2 flex items-center gap-3 opacity-60">
                  <Bell className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-xs flex-1 line-through">{r.title}</span>
                  <button onClick={() => toggleActive(r.id)} className="text-[9px] text-brand hover:underline">Reactivar</button>
                  <button onClick={() => deleteReminder(r.id)} className="text-muted-foreground hover:text-red-500"><Trash2 className="h-3 w-3" /></button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {(showForm || editRem) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-xl bg-white p-4 md:p-6 shadow-2xl mx-4">
            <div className="flex justify-between mb-4"><h3 className="text-sm font-bold">{editRem ? "Editar recordatorio" : "Nuevo recordatorio"}</h3><button onClick={() => { setShowForm(false); setEditRem(null); resetForm(); }} className="rounded p-1 hover:bg-gray-100"><X className="h-4 w-4" /></button></div>
            <div className="space-y-3">
              <input value={form.title} onChange={e => setForm({...form, title: e.target.value})} placeholder="Titulo *" className="w-full rounded border px-3 py-2 text-sm focus:border-brand focus:outline-none" />
              <input value={form.description} onChange={e => setForm({...form, description: e.target.value})} placeholder="Descripcion (opcional)" className="w-full rounded border px-3 py-2 text-sm focus:border-brand focus:outline-none" />
              <div><label className="text-xs font-medium text-muted-foreground">Fecha y hora</label><input value={form.dateTime} onChange={e => setForm({...form, dateTime: e.target.value})} type="datetime-local" className="w-full rounded border px-3 py-2 text-sm mt-1 focus:border-brand focus:outline-none" /></div>
              <div><label className="text-xs font-medium text-muted-foreground">Repetir</label>
                <select value={form.repeat} onChange={e => setForm({...form, repeat: e.target.value as Reminder["repeat"]})} className="w-full rounded border px-3 py-2 text-sm mt-1 focus:border-brand focus:outline-none">
                  <option value="none">No repetir</option><option value="daily">Diario</option><option value="weekly">Semanal</option><option value="monthly">Mensual</option>
                </select>
              </div>
              <fieldset className="space-y-2 rounded-lg border p-3">
                <legend className="px-1 text-xs font-medium text-muted-foreground">Cómo avisarme</legend>
                <label className="flex min-h-10 cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={form.popup} onChange={e => setForm({...form, popup: e.target.checked, sound: e.target.checked ? form.sound : false})} className="h-4 w-4 accent-[var(--accent)]" />
                  <Bell className="h-3.5 w-3.5" />
                  <span className="text-xs">Mostrar popup en pantalla <span className="text-muted-foreground">(en cualquier sección de la app)</span></span>
                </label>
                <label className={`flex min-h-10 items-center gap-2 ${form.popup ? "cursor-pointer" : "opacity-50"}`}>
                  <input type="checkbox" disabled={!form.popup} checked={form.sound && form.popup} onChange={e => setForm({...form, sound: e.target.checked})} className="h-4 w-4 accent-[var(--accent)]" />
                  {form.sound && form.popup ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                  <span className="text-xs">Con sonido y vibración</span>
                </label>
                <button type="button" onClick={testSound} disabled={!form.popup || !form.sound} className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium hover:bg-gray-50 disabled:opacity-40"><Volume2 className="h-3.5 w-3.5" />Probar sonido</button>
              </fieldset>
              <button onClick={editRem ? handleUpdate : addReminder} disabled={!form.title.trim() || !form.dateTime} className="w-full rounded-md bg-brand py-2.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50">{editRem ? "Guardar" : "Crear recordatorio"}</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="fixed bottom-4 right-4 z-50 rounded-lg bg-gray-900 px-4 py-3 text-sm text-white shadow-lg">{toast}</div>}
    </div>
  );
}
