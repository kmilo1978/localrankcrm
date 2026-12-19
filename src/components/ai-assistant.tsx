"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Bot, ExternalLink, Mic, MicOff, Minimize2, Send, Sparkles, X } from "lucide-react";
import { loadFromStorage } from "@/lib/local-storage";
import { loadTags } from "@/lib/tags";
import { getActiveClientAiConfig } from "@/lib/ai-client";
import { executeAgentAction } from "@/lib/ai-agent-actions";
import { loadAuditLogs, loadHelpArticles, loadMacros, loadRoutingRules, loadSlaPolicies } from "@/lib/support-store";
import {
  loadDigitalCards,
  loadDynamicQrs,
  loadNetworkingCaptures,
  loadNetworkingEvents,
  loadNfcCards,
} from "@/lib/networking-store";

type ActionLink = { href: string; label: string };

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  links?: ActionLink[];
};

const SUGGESTIONS = [
  "¿Qué chats tengo pendientes y cómo va el SLA?",
  "Crea una tarea: llamar a Carlos mañana",
  "Agrega una nota interna en Pedro Lety",
  "Llévame a Macros",
];

/** Strip heavy base64 images/blobs and trim lists so Vercel never hits 413 Payload Too Large. */
function trimItems(
  items: unknown,
  limit: number
): Record<string, unknown>[] {
  if (!Array.isArray(items)) return [];
  const out: Record<string, unknown>[] = [];
  for (const item of items.slice(0, limit)) {
    if (!item || typeof item !== "object") continue;
    const copy: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
      if (k === "image" || k === "avatar" || k === "screenshot" || k === "html") continue;
      if (typeof v === "string") {
        if (v.startsWith("data:image/")) continue;
        copy[k] = v.length > 400 ? v.slice(0, 400) : v;
      } else if (Array.isArray(v)) {
        copy[k] = v.slice(0, 10);
      } else {
        copy[k] = v;
      }
    }
    out.push(copy);
  }
  return out;
}

/** Collect compact CRM data from localStorage to send as context to the AI. */
function getCrmContext(): Record<string, unknown> {
  return {
    contacts: trimItems(loadFromStorage("contacts", []), 150),
    pipelineStages: trimItems(loadFromStorage("pipeline_stages", []), 20),
    pipelineLeads: trimItems(loadFromStorage("pipeline_leads", []), 100),
    inboxConversations: trimItems(loadFromStorage("inbox_conversations", []), 30),
    macros: trimItems(loadMacros(), 20),
    slaPolicies: trimItems(loadSlaPolicies(), 10),
    helpArticles: trimItems(loadHelpArticles(), 20),
    routingRules: trimItems(loadRoutingRules(), 15),
    crmTags: trimItems(loadTags(), 30),
    auditLogs: trimItems(loadAuditLogs(), 15),
    calendarAppointments: trimItems(loadFromStorage("calendar_appointments", []), 15),
    focusTasks: trimItems(loadFromStorage("focus_tasks", []), 15),
    checklists: trimItems(loadFromStorage("checklists_v2", []), 15),
    meetingReminders: trimItems(loadFromStorage("meeting_reminders", []), 15),
    automations: trimItems(loadFromStorage("crm_automations", []), 10),
    proposals: trimItems(loadFromStorage("proposals", []), 10),
    projects: trimItems(loadFromStorage("projects_v3", []), 10),
    socialProfiles: trimItems(loadFromStorage("social_profiles", []), 20),
    coldContacts: trimItems(loadFromStorage("cold_contacts", []), 20),
    carteraInvoices: trimItems(loadFromStorage("cartera_invoices", []), 15),
    carteraAgreements: trimItems(loadFromStorage("cartera_agreements", []), 10),
    formEntries: trimItems(loadFromStorage("crm_form_entries", []), 10),
    crmForms: trimItems(loadFromStorage("crm_forms", []), 10),
    radarClips: trimItems(loadFromStorage("radar_clips", []), 10),
    linkedinProfiles: trimItems(loadFromStorage("linkedin_profiles", []), 15),
    notes: trimItems(loadFromStorage("notes", []), 15),
    todos: loadFromStorage("todos", {}),
    companies: trimItems(loadFromStorage("companies", []), 20),
    tasks: trimItems(loadFromStorage("tasks", []), 20),
    suppliers: trimItems(loadFromStorage("suppliers", []), 20),
    reminders: trimItems(loadFromStorage("reminders_v2", []), 15),
    digitalCards: trimItems(loadDigitalCards(), 20),
    dynamicQrs: trimItems(loadDynamicQrs(), 25),
    nfcCards: trimItems(loadNfcCards(), 20),
    networkingEvents: trimItems(loadNetworkingEvents(), 20),
    networkingCaptures: trimItems(loadNetworkingCaptures(), 30),
  };
}

export function AiAssistant() {
  const pathname = usePathname();
  const router = useRouter();
  const isPreview = pathname.startsWith("/preview");
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      content: "Hola. Soy tu asistente IA del CRM. Puedo revisar toda tu información (chats, SLA, CSAT, Centro de Ayuda, macros, contactos, tareas) y guardar cambios o llevarte a cualquier pantalla por texto o voz.",
      timestamp: new Date().toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const recognitionRef = useRef<unknown>(null);
  const messagesEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEnd.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const toggleVoice = useCallback(() => {
    setVoiceNotice(null);
    if (listening) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (recognitionRef.current as any)?.stop?.();
      setListening(false);
      return;
    }

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setVoiceNotice("Tu navegador bloquea el micrófono porque esta dirección no tiene candado (https). Mientras tanto, toca el cuadro de texto y usa el micrófono de tu teclado. Cuando abras el CRM con https funcionará directo.");
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setVoiceNotice("Tu navegador no permite dictado directo. Usa Google Chrome o el micrófono de tu teclado.");
      return;
    }

    const recognition = new SR();
    recognition.lang = "es-ES";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = (e: unknown) => {
      setListening(false);
      const err = e as Record<string, unknown>;
      if (err.error === "not-allowed" || err.error === "service-not-allowed") {
        setVoiceNotice("Permiso de micrófono bloqueado. Toca el ícono junto a la dirección web y permite el micrófono.");
      } else if (err.error === "no-speech") {
        setVoiceNotice("No se escuchó voz. Intenta hablar más cerca del micrófono.");
      } else {
        setVoiceNotice("No se pudo iniciar el micrófono. Verifica tu conexión o usa el micrófono de tu teclado.");
      }
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setInput(transcript);
      // Auto-send on final result
      const lastResult = event.results[event.results.length - 1];
      if (lastResult?.isFinal) {
        setTimeout(() => {
          const btn = document.getElementById("ai-send-btn");
          if (btn) btn.click();
        }, 400);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setVoiceNotice("Error al iniciar el micrófono. Usa el micrófono de tu teclado o abre la versión segura (https).");
    }
  }, [listening]);

  async function send() {
    const text = input.trim();
    if (!text || loading) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content: text,
      timestamp: new Date().toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const history = messages
        .filter((m) => m.id !== "welcome")
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content }));

      const crmContext = getCrmContext();
      const aiConfig = getActiveClientAiConfig();

      const res = await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history,
          crmContext,
          ...(aiConfig ? { aiConfig } : {}),
        }),
      });

      let reply: string;
      const actionLinks: ActionLink[] = [];

      if (!res.ok) {
        const rawText = await res.text().catch(() => "");
        let errMsg: string | undefined;
        try {
          const parsed = JSON.parse(rawText) as { error?: { message?: string } };
          errMsg = parsed?.error?.message;
        } catch {
          // non-JSON response (e.g. Vercel 413/500/504)
        }
        reply = res.status === 503
          ? "El asistente IA no está configurado. Agrega tu clave en Ajustes > IA / APIs o en las variables de entorno."
          : errMsg ?? `Error ${res.status}: ${rawText ? rawText.slice(0, 140) : "No se pudo completar la consulta."}`;
      } else {
        const data = await res.json();
        reply = data.text;
        const incomingActions: Record<string, unknown>[] = [];
        if (Array.isArray(data.actions)) {
          for (const a of data.actions) {
            if (a && typeof a === "object") incomingActions.push(a as Record<string, unknown>);
          }
        } else if (data.action && typeof data.action === "object") {
          incomingActions.push(data.action as Record<string, unknown>);
        }

        const notes: string[] = [];
        for (const act of incomingActions) {
          const resAction = executeAgentAction(act, isPreview);
          if (resAction.message) notes.push(`• ${resAction.message}`);
          if (resAction.navigateTo && resAction.navigateLabel) {
            if (!actionLinks.some((l) => l.href === resAction.navigateTo)) {
              actionLinks.push({ href: resAction.navigateTo, label: resAction.navigateLabel });
            }
            if (act.type === "navigate") {
              router.push(resAction.navigateTo);
            }
          }
        }
        if (notes.length > 0) {
          reply = `${reply}\n\n${notes.join("\n")}`;
        }
      }

      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: reply,
        timestamp: new Date().toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }),
        links: actionLinks.length > 0 ? actionLinks : undefined,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch {
      setMessages((prev) => [...prev, {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: "Error de conexión. Verifica tu internet e intenta de nuevo.",
        timestamp: new Date().toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }),
      }]);
    } finally {
      setLoading(false);
    }
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="fixed bottom-20 right-4 md:bottom-4 z-40 flex h-11 w-11 md:h-12 md:w-12 items-center justify-center rounded-full bg-brand text-white shadow-lg hover:scale-105 transition-transform" title="Asistente IA" aria-label="Abrir Asistente IA">
        <Sparkles className="h-4 w-4 md:h-5 md:w-5" />
      </button>
    );
  }

  return (
    <div className="fixed bottom-0 right-0 md:bottom-6 md:right-6 z-40 flex h-[100dvh] w-full md:h-[520px] md:w-[390px] flex-col md:rounded-xl border bg-white shadow-2xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between bg-brand px-4 py-3">
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5 text-white" />
          <div>
            <p className="text-sm font-semibold text-white">Asistente IA</p>
            <p className="text-[10px] text-white/70">Consulta y ejecuta acciones por voz o texto</p>
          </div>
        </div>
        <div className="flex gap-1">
          <button onClick={() => setOpen(false)} aria-label="Minimizar asistente" className="rounded p-1 text-white/70 hover:text-white hover:bg-white/10"><Minimize2 className="h-4 w-4" /></button>
          <button onClick={() => setOpen(false)} aria-label="Cerrar asistente" className="rounded p-1 text-white/70 hover:text-white hover:bg-white/10"><X className="h-4 w-4" /></button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${msg.role === "user" ? "bg-brand text-white" : "bg-gray-100 text-foreground"}`}>
              <p className="whitespace-pre-wrap leading-relaxed text-xs">
                {msg.content.split("**").map((part, i) => i % 2 === 1 ? <strong key={i}>{part}</strong> : part)}
              </p>
              {msg.links && msg.links.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {msg.links.map((lnk) => (
                    <button
                      key={lnk.href}
                      onClick={() => router.push(lnk.href)}
                      className="inline-flex items-center gap-1 rounded bg-white border px-2 py-1 text-[10px] font-medium text-brand hover:bg-brand/5"
                    >
                      <ExternalLink className="h-3 w-3" />{lnk.label}
                    </button>
                  ))}
                </div>
              )}
              <p className={`mt-1 text-[9px] ${msg.role === "user" ? "text-white/60" : "text-muted-foreground"}`}>{msg.timestamp}</p>
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="rounded-lg bg-gray-100 px-3 py-2">
              <span className="text-xs text-muted-foreground animate-pulse">Procesando...</span>
            </div>
          </div>
        )}
        <div ref={messagesEnd} />
      </div>

      {/* Suggestions */}
      {messages.length <= 2 && (
        <div className="px-3 pb-2 flex flex-wrap gap-1">
          {SUGGESTIONS.map((s) => (
            <button key={s} onClick={() => setInput(s)} className="rounded-full border px-2 py-0.5 text-[9px] text-muted-foreground hover:bg-gray-50 hover:text-foreground">{s}</button>
          ))}
        </div>
      )}

      {/* Input */}
      <div className="border-t p-3">
        {voiceNotice && (
          <div className="mb-2 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] leading-snug text-amber-900">
            <span className="flex-1">{voiceNotice}</span>
            <button type="button" onClick={() => setVoiceNotice(null)} aria-label="Cerrar aviso" className="shrink-0 rounded p-0.5 hover:bg-amber-100">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <div className="flex gap-1.5">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder={listening ? "🎙️ Escuchando..." : "Escribe o usa el micrófono..."}
            disabled={loading}
            className={`flex-1 rounded-md border px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand disabled:opacity-50 ${listening ? "border-brand bg-brand/5 ring-1 ring-brand" : ""}`}
          />
          <button
            onClick={toggleVoice}
            type="button"
            className={`rounded-md p-2 transition-colors shrink-0 ${listening ? "bg-brand text-white animate-pulse shadow-lg shadow-brand/30" : "border text-muted-foreground hover:bg-gray-50 hover:text-brand"}`}
            title={listening ? "Detener" : "Hablar"}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            id="ai-send-btn"
            onClick={send}
            disabled={!input.trim() || loading}
            className="rounded-md bg-brand p-2 text-white hover:bg-brand-hover disabled:opacity-50 shrink-0"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
