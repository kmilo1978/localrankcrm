"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Heart,
  MessageCircle,
  Plus,
  Repeat2,
  Share,
  ThumbsUp,
  Trash2,
  TrendingUp,
  UserPlus,
  X,
} from "lucide-react";
import { generateId, loadFromStorage, saveToStorage } from "@/lib/local-storage";

type PlatformId = "Instagram" | "Facebook" | "LinkedIn" | "X (Twitter)" | "TikTok" | "Telegram";
type InteractionType = "comment" | "dm" | "like" | "mention" | "share";

type SocialInteraction = {
  id: string;
  platform: PlatformId;
  type: InteractionType;
  user: string;
  content: string;
  responded: boolean;
  createdAt: string;
};

const PLATFORMS: Array<{ id: PlatformId; icon: typeof Heart; color: string }> = [
  { id: "Instagram", icon: Heart, color: "text-pink-500" },
  { id: "Facebook", icon: ThumbsUp, color: "text-indigo-500" },
  { id: "LinkedIn", icon: ThumbsUp, color: "text-sky-600" },
  { id: "X (Twitter)", icon: Heart, color: "text-gray-800" },
  { id: "TikTok", icon: MessageCircle, color: "text-slate-900" },
  { id: "Telegram", icon: MessageCircle, color: "text-cyan-500" },
];

const TYPE_ICONS: Record<InteractionType, typeof MessageCircle> = {
  comment: MessageCircle,
  dm: MessageCircle,
  like: Heart,
  mention: Repeat2,
  share: Share,
};

const TYPE_LABELS: Record<InteractionType, string> = {
  comment: "Comentario",
  dm: "DM",
  like: "Like",
  mention: "Mención",
  share: "Compartido",
};

export default function SocialPage() {
  const [items, setItems] = useState<SocialInteraction[]>([]);
  const [filterPlatform, setFilterPlatform] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<"all" | "pending" | "responded">("all");
  const [showNew, setShowNew] = useState(false);
  const [toast, setToast] = useState("");
  const [form, setForm] = useState<{
    platform: PlatformId;
    type: InteractionType;
    user: string;
    content: string;
  }>({
    platform: "Instagram",
    type: "comment",
    user: "",
    content: "",
  });

  useEffect(() => {
    setItems(loadFromStorage<SocialInteraction[]>("social_interactions", []));
  }, []);

  function save(next: SocialInteraction[]) {
    setItems(next);
    saveToStorage("social_interactions", next);
  }

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2500);
  }

  function addInteraction() {
    if (!form.user.trim() || !form.content.trim()) return;
    const entry: SocialInteraction = {
      id: generateId(),
      platform: form.platform,
      type: form.type,
      user: form.user.trim(),
      content: form.content.trim(),
      responded: false,
      createdAt: new Date().toISOString(),
    };
    save([entry, ...items]);
    setForm({ platform: form.platform, type: "comment", user: "", content: "" });
    setShowNew(false);
    notify("Interacción guardada");
  }

  function toggleResponded(id: string) {
    save(items.map((i) => (i.id === id ? { ...i, responded: !i.responded } : i)));
  }

  function removeItem(id: string) {
    save(items.filter((i) => i.id !== id));
    notify("Interacción eliminada");
  }

  function sendToContacts(item: SocialInteraction) {
    const cleanName = item.user.replace(/^@/, "").trim() || item.user;
    const existing = loadFromStorage<Array<Record<string, unknown>>>("contacts", []);
    const duplicate = existing.some(
      (c) => String(c.name || "").trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      notify(`${cleanName} ya está en Contactos`);
      return;
    }
    const newContact = {
      id: generateId(),
      name: cleanName,
      phone: "",
      email: "",
      company: "",
      role: "",
      image: "",
      archived: false,
      tags: [item.platform, "Redes sociales"],
      createdAt: new Date().toISOString().split("T")[0]!,
      customFields: [{ id: generateId(), label: `Perfil ${item.platform}`, value: item.user }],
      notes: [{ id: generateId(), content: `${TYPE_LABELS[item.type]} en ${item.platform}: ${item.content}`, createdAt: new Date().toISOString().split("T")[0]! }],
      reminders: [],
    };
    saveToStorage("contacts", [newContact, ...existing]);
    notify(`${cleanName} guardado en Contactos`);
  }

  const platformStats = useMemo(() => {
    return PLATFORMS.map((p) => {
      const pItems = items.filter((i) => i.platform === p.id);
      return {
        ...p,
        likes: pItems.filter((i) => i.type === "like").length,
        comments: pItems.filter((i) => i.type === "comment").length,
        dms: pItems.filter((i) => i.type === "dm").length,
        shares: pItems.filter((i) => i.type === "share" || i.type === "mention").length,
        total: pItems.length,
      };
    });
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (filterPlatform !== "all" && item.platform !== filterPlatform) return false;
      if (filterStatus === "pending" && item.responded) return false;
      if (filterStatus === "responded" && !item.responded) return false;
      return true;
    });
  }, [items, filterPlatform, filterStatus]);

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <TrendingUp className="h-6 w-6 text-brand" />
              Social Engagement
            </h1>
            <p className="text-sm text-muted-foreground">
              Registra y gestiona comentarios, DMs, menciones y likes reales de tus redes, y envíalos a Contactos en 1 clic.
            </p>
          </div>
          <button
            onClick={() => setShowNew((v) => !v)}
            className="flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover"
          >
            <Plus className="h-4 w-4" />
            Registrar interacción
          </button>
        </div>

        {/* New interaction form */}
        {showNew && (
          <div className="rounded-xl border bg-white p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Nueva interacción social</h3>
              <button onClick={() => setShowNew(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select
                value={form.platform}
                onChange={(e) => setForm((f) => ({ ...f, platform: e.target.value as PlatformId }))}
                className="rounded-md border px-3 py-2 text-sm"
              >
                {PLATFORMS.map((p) => (
                  <option key={p.id} value={p.id}>{p.id}</option>
                ))}
              </select>
              <select
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as InteractionType }))}
                className="rounded-md border px-3 py-2 text-sm"
              >
                {Object.entries(TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
              <input
                value={form.user}
                onChange={(e) => setForm((f) => ({ ...f, user: e.target.value }))}
                placeholder="Usuario (ej: @clinica_sonrisa)"
                className="rounded-md border px-3 py-2 text-sm focus:border-brand focus:outline-none"
              />
            </div>
            <textarea
              value={form.content}
              onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
              rows={2}
              placeholder="¿Qué comentó, preguntó o escribió?"
              className="w-full rounded-md border px-3 py-2 text-sm focus:border-brand focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowNew(false)} className="rounded-md border px-3 py-1.5 text-xs hover:bg-gray-50">
                Cancelar
              </button>
              <button
                onClick={addInteraction}
                disabled={!form.user.trim() || !form.content.trim()}
                className="rounded-md bg-brand px-4 py-1.5 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-50"
              >
                Guardar interacción
              </button>
            </div>
          </div>
        )}

        {/* Real Platform Counters */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {platformStats.map((p) => (
            <button
              key={p.id}
              onClick={() => setFilterPlatform(filterPlatform === p.id ? "all" : p.id)}
              className={`rounded-lg border bg-white p-3.5 text-left transition-colors ${filterPlatform === p.id ? "border-brand ring-1 ring-brand/30" : "hover:bg-gray-50"}`}
            >
              <div className="flex items-center gap-2 mb-2.5">
                <p.icon className={`h-4 w-4 ${p.color}`} />
                <span className="text-xs font-semibold truncate">{p.id}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-center text-[10px]">
                <div><p className="text-sm font-bold">{p.likes}</p><p className="text-muted-foreground">Likes</p></div>
                <div><p className="text-sm font-bold">{p.comments}</p><p className="text-muted-foreground">Coment.</p></div>
                <div><p className="text-sm font-bold">{p.dms}</p><p className="text-muted-foreground">DMs</p></div>
                <div><p className="text-sm font-bold">{p.shares}</p><p className="text-muted-foreground">Menc./Sh.</p></div>
              </div>
            </button>
          ))}
        </div>

        {/* Interactions list */}
        <div className="rounded-xl border bg-white p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-sm">
              Interacciones registradas ({filtered.length})
            </h3>
            <div className="flex gap-1.5">
              {(["all", "pending", "responded"] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setFilterStatus(st)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${filterStatus === st ? "bg-brand text-white" : "border hover:bg-gray-50"}`}
                >
                  {st === "all" ? "Todas" : st === "pending" ? "Pendientes" : "Respondidas"}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
              No hay interacciones registradas aún. Usa <strong>Registrar interacción</strong> para llevar el control real de comentarios y DMs.
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map((item) => {
                const Icon = TYPE_ICONS[item.type] || MessageCircle;
                return (
                  <div key={item.id} className="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 hover:bg-gray-50/50">
                    <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-[200px]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold">{item.user}</span>
                        <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px]">{item.platform}</span>
                        <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px]">{TYPE_LABELS[item.type]}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">{item.content}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => toggleResponded(item.id)}
                        className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-medium ${item.responded ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {item.responded ? "Respondido" : "Pendiente"}
                      </button>
                      <button
                        onClick={() => sendToContacts(item)}
                        className="flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-medium hover:bg-gray-50"
                        title="Guardar en Contactos"
                      >
                        <UserPlus className="h-3 w-3 text-brand" />
                        Contacto
                      </button>
                      <button
                        onClick={() => removeItem(item.id)}
                        className="rounded p-1 text-muted-foreground hover:text-red-600"
                        title="Eliminar"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-lg bg-gray-900 px-4 py-3 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
