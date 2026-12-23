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
  // Free models (OpenRouter $0)
  { id: "openrouter/free", name: "Router Gratis Automático", provider: "OpenRouter", speed: "Rápido", cost: "Gratis" },
  { id: "google/gemma-4-31b-it:free", name: "Gemma 4 31B", provider: "Google", speed: "Medio", cost: "Gratis" },
  { id: "google/gemma-4-26b-a4b-it:free", name: "Gemma 4 26B", provider: "Google", speed: "Rápido", cost: "Gratis" },
  { id: "nvidia/nemotron-3.5-lightning:free", name: "Nemotron 3.5 Lightning", provider: "NVIDIA", speed: "Rápido", cost: "Gratis" },
  { id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", name: "Nemotron 3 Nano 30B", provider: "NVIDIA", speed: "Rápido", cost: "Gratis" },
  { id: "baidu/ernie-5.5-flash-preview:free", name: "ERNIE 5.5 Flash", provider: "Baidu", speed: "Rápido", cost: "Gratis" },
  // Low cost (paid)
  { id: "openai/gpt-4o-mini", name: "GPT-4o Mini", provider: "OpenAI", speed: "Rápido", cost: "$" },
  { id: "google/gemini-2.5-flash-lite", name: "Gemini 2.5 Flash Lite", provider: "Google", speed: "Muy rápido", cost: "$" },
  { id: "google/gemini-2.5-flash", name: "Gemini 2.5 Flash", provider: "Google", speed: "Rápido", cost: "$" },
  { id: "deepseek/deepseek-chat-v3.1", name: "DeepSeek V3.1", provider: "DeepSeek", speed: "Rápido", cost: "$" },
  { id: "anthropic/claude-haiku-4.5", name: "Claude Haiku 4.5", provider: "Anthropic", speed: "Rápido", cost: "$" },
  { id: "openai/gpt-4.1-mini", name: "GPT-4.1 Mini", provider: "OpenAI", speed: "Rápido", cost: "$" },
  { id: "openrouter/auto", name: "OpenRouter Auto", provider: "OpenRouter", speed: "Rápido", cost: "$" },
  // Mid cost (paid)
  { id: "openai/gpt-4o", name: "GPT-4o", provider: "OpenAI", speed: "Medio", cost: "$$" },
  { id: "anthropic/claude-sonnet-4.5", name: "Claude Sonnet 4.5", provider: "Anthropic", speed: "Medio", cost: "$$" },
  { id: "anthropic/claude-sonnet-4.6", name: "Claude Sonnet 4.6", provider: "Anthropic", speed: "Medio", cost: "$$" },
  { id: "google/gemini-2.5-pro", name: "Gemini 2.5 Pro", provider: "Google", speed: "Medio", cost: "$$" },
  // Premium (paid)
  { id: "anthropic/claude-opus-4.5", name: "Claude Opus 4.5", provider: "Anthropic", speed: "Lento", cost: "$$$" },
];

const RETIRED_MODELS: Record<string, string> = {
  "anthropic/claude-sonnet-4": "anthropic/claude-sonnet-4.5",
  "anthropic/claude-haiku-3.5": "anthropic/claude-haiku-4.5",
  "anthropic/claude-opus-4": "anthropic/claude-opus-4.5",
  "google/gemini-2.0-flash": "google/gemini-2.5-flash",
  "google/gemini-2.0-flash-001": "google/gemini-2.5-flash",
  "deepseek/deepseek-chat-v3-0324:free": "openai/gpt-4o-mini",
  "nvidia/llama-3.1-nemotron-70b": "nvidia/nemotron-3.5-lightning-30b-a3b",
  "meta/llama-3.1-405b-instruct": "nvidia/nemotron-3.5-super-vl-120b-a12b",
  "mistralai/mixtral-8x22b": "mistralai/mistral-large-4-1t-a52b",
};

function upgradeRetiredModel(model: string): string {
  const m = model.trim();
  return RETIRED_MODELS[m] ?? m;
}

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

/** Return configured providers in rotation order without combining their credentials. */
export function getConfiguredClientAiConfigs(): ClientAiConfig[] {
  if (typeof window === "undefined") return [];
  try {
    const defaultModel = localStorage.getItem("localrank_default_ai_model")?.trim() || "";
    const providersRaw = localStorage.getItem("localrank_ai_providers");
    const parsed = providersRaw ? JSON.parse(providersRaw) as Record<string, StoredProviderEntry> : {};
    const configs: ClientAiConfig[] = [];
    const seen = new Set<string>();
    const add = (providerId: string, cfg: StoredProviderEntry, fallbackBaseUrl = "https://openrouter.ai/api/v1") => {
      const apiKey = cfg.apiKey?.trim() || "";
      if (apiKey.length <= 10) return;
      const baseUrl = normalizeBaseUrl(cfg.baseUrl || fallbackBaseUrl, providerId);
      const fingerprint = `${providerId}|${baseUrl}|${apiKey}`;
      if (seen.has(fingerprint)) return;
      seen.add(fingerprint);
      configs.push({ providerId, apiKey, baseUrl, model: cfg.model?.trim() || defaultModel || "openai/gpt-4o-mini" });
    };

    const directKey = localStorage.getItem("localrank_openrouter_key")?.trim();
    // Rotate enabled providers plus the quick OpenRouter key when it is configured.
    for (const [id, cfg] of Object.entries(parsed)) if (cfg?.enabled) add(id, cfg);
    if (directKey && directKey.length > 10) add("openrouter", { apiKey: directKey }, "https://openrouter.ai/api/v1");
    if (configs.length > 0) return configs;

    // Keep existing setups working when users have not enabled a provider switch.
    for (const [id, cfg] of Object.entries(parsed)) add(id, cfg);
    return configs;
  } catch {
    return [];
  }
}

/**
 * Obtiene la configuración activa completa (clave, URL base y modelo) del MISMO proveedor,
 * evitando mezclar la API key de un proveedor con la URL de otro.
 */
export function getActiveClientAiConfig(): ClientAiConfig | null {
  return getConfiguredClientAiConfigs()[0] || null;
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
  if (savedDefault) return upgradeRetiredModel(savedDefault);
  const active = getActiveClientAiConfig();
  return upgradeRetiredModel(active?.model || "openai/gpt-4o-mini");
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

async function callConfiguredAiProvider(messages: AiMessage[], config: ClientAiConfig, model?: string): Promise<string> {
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

/** Try enabled providers in round-robin order, failing over when one is out of credits or unavailable. */
export async function callAI(messages: AiMessage[], model?: string): Promise<string> {
  const configs = getConfiguredClientAiConfigs();

  // Sin claves locales: delega al servidor (/api/ai/complete usa process.env).
  if (configs.length === 0) return callViaServer(messages, model, null);

  let startIndex = 0;
  try {
    const storedIndex = Number(localStorage.getItem("localrank_ai_rotation_index"));
    if (Number.isFinite(storedIndex) && storedIndex >= 0) startIndex = storedIndex % configs.length;
  } catch {}

  const failures: string[] = [];
  for (let offset = 0; offset < configs.length; offset++) {
    const index = (startIndex + offset) % configs.length;
    const config = configs[index]!;
    const result = await callConfiguredAiProvider(messages, config, offset === 0 ? model : undefined);
    const providerFailed = result.startsWith("[Error IA]") || result.startsWith("[IA no conectada]") || result.startsWith("[Sin respuesta de la IA]");
    if (!providerFailed) {
      try { localStorage.setItem("localrank_ai_rotation_index", String((index + 1) % configs.length)); } catch {}
      return result;
    }
    failures.push(`${config.providerId}: ${result}`);
  }

  try { localStorage.setItem("localrank_ai_rotation_index", String((startIndex + 1) % configs.length)); } catch {}
  if (failures.length > 0 && failures.every((failure) => failure.includes("[Error IA] 402"))) {
    return `[Error IA] Los proveedores habilitados agotaron sus créditos. Revisa Google AI Studio, OpenRouter o NVIDIA en Ajustes → IA / APIs, o habilita otro proveedor con clave disponible. Probé: ${failures.join(" | ")}`;
  }
  return failures[failures.length - 1] || "[Error IA] Ningún proveedor de IA disponible.";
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
