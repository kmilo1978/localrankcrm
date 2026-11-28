import { loadFromStorage } from "@/lib/local-storage";

/**
 * AI Client: conecta con OpenRouter y otros proveedores compatibles desde el navegador,
 * y usa /api/ai/complete como respaldo/proxy cuando la clave está en el servidor
 * o cuando el proveedor (ej. Anthropic) bloquea peticiones directas desde el navegador.
 */

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

export type AiMessage = { role: "system" | "user" | "assistant"; content: string };

export type ClientAiConfig = {
  providerId: string;
  apiKey: string;
  baseUrl: string;
  model: string;
};

/** Available models */
export const AI_MODELS = [
  // Low cost (reliable with credit)
  { id: "openai/gpt-4o-mini", name: "GPT-4o Mini", provider: "OpenAI", speed: "Rápido", cost: "$" },
  { id: "google/gemini-2.0-flash-001", name: "Gemini 2.0 Flash", provider: "Google", speed: "Rápido", cost: "$" },
  { id: "anthropic/claude-haiku-3.5", name: "Claude Haiku 3.5", provider: "Anthropic", speed: "Rápido", cost: "$" },
  { id: "deepseek/deepseek-chat", name: "DeepSeek Chat", provider: "DeepSeek", speed: "Rápido", cost: "$" },
  { id: "meta-llama/llama-3.1-70b-instruct", name: "Llama 3.1 70B", provider: "Meta", speed: "Medio", cost: "$" },
  // Mid cost
  { id: "openai/gpt-4o", name: "GPT-4o", provider: "OpenAI", speed: "Medio", cost: "$$" },
  { id: "anthropic/claude-sonnet-4", name: "Claude Sonnet 4", provider: "Anthropic", speed: "Medio", cost: "$$" },
  { id: "google/gemini-2.5-pro", name: "Gemini 2.5 Pro", provider: "Google", speed: "Medio", cost: "$$" },
  { id: "mistralai/mistral-large", name: "Mistral Large", provider: "Mistral", speed: "Medio", cost: "$$" },
  // Premium
  { id: "anthropic/claude-opus-4", name: "Claude Opus 4", provider: "Anthropic", speed: "Lento", cost: "$$$" },
  { id: "openai/o1", name: "o1 (Reasoning)", provider: "OpenAI", speed: "Lento", cost: "$$$" },
  // Free models (OpenRouter)
  { id: "google/gemma-3-1b-it:free", name: "Gemma 3 1B", provider: "Google", speed: "Muy rápido", cost: "Gratis" },
  { id: "google/gemma-3-4b-it:free", name: "Gemma 3 4B", provider: "Google", speed: "Rápido", cost: "Gratis" },
  { id: "meta-llama/llama-3.2-3b-instruct:free", name: "Llama 3.2 3B", provider: "Meta", speed: "Rápido", cost: "Gratis" },
  { id: "mistralai/mistral-small-3.1-24b-instruct:free", name: "Mistral Small 3.1", provider: "Mistral", speed: "Medio", cost: "Gratis" },
  { id: "deepseek/deepseek-chat-v3-0324:free", name: "DeepSeek V3", provider: "DeepSeek", speed: "Medio", cost: "Gratis" },
  { id: "qwen/qwen3-14b:free", name: "Qwen 3 14B", provider: "Qwen", speed: "Medio", cost: "Gratis" },
  { id: "qwen/qwen3-32b:free", name: "Qwen 3 32B", provider: "Qwen", speed: "Medio", cost: "Gratis" },
  { id: "microsoft/phi-4-reasoning-plus:free", name: "Phi 4 Reasoning", provider: "Microsoft", speed: "Medio", cost: "Gratis" },
];

type StoredProviderEntry = {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  enabled?: boolean;
};

/** Normaliza la Base URL guardada en Ajustes para evitar rutas rotas o /v1 duplicado. */
export function normalizeBaseUrl(rawUrl: string, providerId?: string): string {
  const clean = rawUrl.trim().replace(/\/+$/, "");
  if (!clean) return "https://openrouter.ai/api/v1";
  if (clean === "https://openrouter.ai/api") return "https://openrouter.ai/api/v1";
  if (
    clean === "https://generativelanguage.googleapis.com/v1beta" ||
    (providerId === "google" && clean.endsWith("/v1beta"))
  ) {
    return `${clean}/openai`;
  }
  return clean;
}

function buildEndpointUrl(baseUrl: string, providerId?: string): string {
  const normalized = normalizeBaseUrl(baseUrl, providerId);
  if (normalized.endsWith("/chat/completions")) return normalized;
  if (normalized.includes("api.perplexity.ai")) return `${normalized}/chat/completions`;
  if (normalized.endsWith("/v1") || normalized.endsWith("/openai")) {
    return `${normalized}/chat/completions`;
  }
  return `${normalized}/v1/chat/completions`;
}

/**
 * Obtiene la configuración activa completa (clave, URL base y modelo) del MISMO proveedor,
 * evitando mezclar la API key de un proveedor con la URL de otro.
 */
export function getActiveClientAiConfig(): ClientAiConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const defaultModel = localStorage.getItem("localrank_default_ai_model")?.trim() || "";
    const providersRaw = localStorage.getItem("localrank_ai_providers");
    if (providersRaw) {
      const parsed = JSON.parse(providersRaw) as Record<string, StoredProviderEntry>;
      // 1. Proveedor habilitado explícitamente con API key
      for (const [id, cfg] of Object.entries(parsed)) {
        if (cfg?.enabled && cfg.apiKey && cfg.apiKey.trim().length > 10) {
          return {
            providerId: id,
            apiKey: cfg.apiKey.trim(),
            baseUrl: normalizeBaseUrl(cfg.baseUrl || "https://openrouter.ai/api/v1", id),
            model: cfg.model?.trim() || defaultModel || "openai/gpt-4o-mini",
          };
        }
      }
    }

    // 2. Clave rápida de OpenRouter (desde Constructor IA)
    const directKey = localStorage.getItem("localrank_openrouter_key")?.trim();
    if (directKey && directKey.length > 10) {
      return {
        providerId: "openrouter",
        apiKey: directKey,
        baseUrl: "https://openrouter.ai/api/v1",
        model: defaultModel || "openai/gpt-4o-mini",
      };
    }

    // 3. Proveedor con clave guardada aunque no tenga el switch encendido
    if (providersRaw) {
      const parsed = JSON.parse(providersRaw) as Record<string, StoredProviderEntry>;
      for (const [id, cfg] of Object.entries(parsed)) {
        if (cfg?.apiKey && cfg.apiKey.trim().length > 10) {
          return {
            providerId: id,
            apiKey: cfg.apiKey.trim(),
            baseUrl: normalizeBaseUrl(cfg.baseUrl || "https://openrouter.ai/api/v1", id),
            model: cfg.model?.trim() || defaultModel || "openai/gpt-4o-mini",
          };
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

/** Check if AI is configured locally in the browser */
export function isAiConfigured(): boolean {
  return !!getActiveClientAiConfig();
}

/** Check if AI is configured either locally or on the server */
export async function isAnyAiConfigured(): Promise<boolean> {
  if (isAiConfigured()) return true;
  if (typeof window === "undefined") return false;
  try {
    const res = await fetch("/api/ai/complete");
    if (!res.ok) return false;
    const data = (await res.json()) as { aiConfigured?: boolean };
    return Boolean(data.aiConfigured);
  } catch {
    return false;
  }
}

/** Save API key to localStorage (for quick setup from AI Builder) */
export function saveAiKey(key: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem("localrank_openrouter_key", key.trim());
}

/** Get preferred default model from localStorage */
export function getPreferredModel(): string {
  if (typeof window === "undefined") return "openai/gpt-4o-mini";
  const savedDefault = localStorage.getItem("localrank_default_ai_model")?.trim();
  if (savedDefault) return savedDefault;
  const active = getActiveClientAiConfig();
  return active?.model || "openai/gpt-4o-mini";
}

/** Get current model name */
export function getModelName(modelId: string): string {
  return AI_MODELS.find((m) => m.id === modelId)?.name || modelId;
}

async function callViaServer(
  messages: AiMessage[],
  model?: string,
  aiConfig?: ClientAiConfig | null
): Promise<string> {
  const res = await fetch("/api/ai/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages,
      ...(model ? { model } : {}),
      ...(aiConfig ? { aiConfig } : {}),
    }),
  });
  const data = (await res.json().catch(() => null)) as {
    text?: string;
    error?: { message?: string };
  } | null;
  if (!res.ok) {
    if (res.status === 503) {
      return "[IA no conectada] Configura tu API key en Ajustes → IA / APIs o en las variables de entorno del servidor.";
    }
    return `[Error IA] ${res.status}: ${data?.error?.message || "No se pudo completar la solicitud."}`;
  }
  return data?.text || "[Sin respuesta de la IA]";
}

/** Call configured AI provider (client key or server env fallback) */
export async function callAI(messages: AiMessage[], model?: string): Promise<string> {
  const config = getActiveClientAiConfig();

  // Sin clave en navegador: delega al servidor (/api/ai/complete usa process.env)
  if (!config) {
    return callViaServer(messages, model, null);
  }

  // Anthropic bloquea CORS en navegador y usa /v1/messages: enrutar siempre por servidor
  if (config.providerId === "anthropic" || config.baseUrl.includes("api.anthropic.com")) {
    return callViaServer(messages, model || config.model, config);
  }

  const chosenModel = model?.trim() || config.model || "openai/gpt-4o-mini";
  const url = buildEndpointUrl(config.baseUrl, config.providerId);

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    };
    if (url.includes("openrouter.ai")) {
      headers["HTTP-Referer"] =
        typeof window !== "undefined" ? window.location.origin : "https://localrank.com.co";
      headers["X-Title"] = "LocalRank CRM";
    }

    const response = await fetch(url || OPENROUTER_URL, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: chosenModel,
        messages,
        max_tokens: 1500,
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      const error = await response.text().catch(() => "");
      return `[Error IA] ${response.status}: ${error.slice(0, 220)}`;
    }

    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    return data.choices?.[0]?.message?.content || "[Sin respuesta de la IA]";
  } catch {
    // Si el proveedor bloquea CORS desde el navegador, reintentar vía backend del CRM
    return callViaServer(messages, chosenModel, config);
  }
}

/** Generate CRM-specific AI response with full context */
export async function crmAI(prompt: string, model?: string): Promise<string> {
  let context = "";
  if (typeof window !== "undefined") {
    try {
      const contacts = loadFromStorage<Array<{ name: string; company?: string; email?: string }>>("contacts", []);
      const tasks = loadFromStorage<Array<{ title: string; dueDate?: string; priority?: string; status?: string; done?: boolean }>>("tasks", []);
      const opportunities = loadFromStorage<Array<{ name: string; company?: string; value?: number; stage?: string }>>("opportunities", []);
      const notes = loadFromStorage<Array<unknown>>("notes", []);
      const pipeline = loadFromStorage<Array<unknown>>("pipeline_leads", []);

      const pendingTasks = tasks.filter((t) => !t.done && t.status !== "completed").length;

      context = `
DATOS ACTUALES DEL CRM:
- ${contacts.length} contactos (${contacts.slice(0, 5).map((c) => c.name).join(", ")}${contacts.length > 5 ? "..." : ""})
- ${pendingTasks} tareas pendientes de ${tasks.length} total
- ${opportunities.length} oportunidades activas
- ${pipeline.length} leads en pipeline
- ${notes.length} notas

CONTACTOS RECIENTES: ${JSON.stringify(contacts.slice(0, 3).map((c) => ({ nombre: c.name, empresa: c.company, email: c.email })))}
TAREAS PENDIENTES: ${JSON.stringify(tasks.filter((t) => !t.done && t.status !== "completed").slice(0, 3).map((t) => ({ titulo: t.title, fecha: t.dueDate, prioridad: t.priority })))}
OPORTUNIDADES: ${JSON.stringify(opportunities.slice(0, 3).map((o) => ({ nombre: o.name, empresa: o.company, valor: o.value, etapa: o.stage })))}
`;
    } catch {}
  }

  const systemMessage: AiMessage = {
    role: "system",
    content: `Eres el asistente central de LocalRank CRM. Tienes 3 funciones principales:

1. CONSULTAR: Responde preguntas sobre los datos del CRM usando la información proporcionada. Sé preciso con números y nombres.
2. GUIAR: Da instrucciones paso a paso cuando el usuario no sabe cómo hacer algo. Indica exactamente dónde hacer clic y qué escribir.
3. EJECUTAR: Cuando te pidan crear algo (tarea, nota, contacto, etc.), confirma qué vas a hacer y muestra el resultado.

Responde SIEMPRE en español. Sé conciso pero completo. Si no tienes datos suficientes para responder, dilo claramente y sugiere qué hacer.

${context}

MÓDULOS DISPONIBLES: Dashboard, Prospección (Radar, Lead Finder, Email Finder), CRM (Contactos, Pipeline, Oportunidades, Tareas, Calendario), Conversaciones, IA (Constructor, Cotizador, Scoring), Operación (Notas, Checklists, To-Do, Recordatorios), Equipo (Workspace, Bóveda), Datos (Analytics, Archivos, Auditoría).`,
  };

  return callAI([systemMessage, { role: "user", content: prompt }], model);
}

/** AI Agents by function */
export const AI_AGENTS = [
  { id: "sales", name: "Agente de Ventas", system: "Eres un experto en ventas B2B. Ayudas a redactar propuestas, hacer follow-ups, calificar leads y cerrar tratos.", icon: "💼" },
  { id: "support", name: "Agente de Soporte", system: "Eres un agente de soporte al cliente. Respondes preguntas, resuelves problemas y escalas cuando es necesario.", icon: "🎯" },
  { id: "marketing", name: "Agente de Marketing", system: "Eres un experto en marketing digital. Ayudas con copy, campañas, análisis de métricas y estrategia de contenido.", icon: "📢" },
  { id: "analyst", name: "Agente Analista", system: "Eres un analista de datos de CRM. Interpretas métricas, identificas tendencias y sugieres optimizaciones.", icon: "📊" },
  { id: "writer", name: "Agente Escritor", system: "Eres un redactor profesional. Generas emails, propuestas, textos de venta y contenido comercial de alta calidad.", icon: "✍️" },
  { id: "automation", name: "Agente de Automatización", system: "Eres un experto en automatización de procesos. Diseñas flujos, triggers y acciones para optimizar operaciones.", icon: "⚡" },
];
