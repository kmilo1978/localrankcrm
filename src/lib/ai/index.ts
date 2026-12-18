import type { z } from "zod";
import { getAiEnv, isAiConfigured } from "@/lib/env";
import { redactSecrets } from "@/lib/security";

/**
 * Adaptador LLM multi-proveedor — ÚNICA frontera con el proveedor de IA
 * (Constitución II). Regla operativa: la salida del modelo es impredecible;
 * todo consumo pasa por extracción robusta + Zod + reintentos, y un hipo del
 * proveedor jamás propaga excepción (resultado `error` tipado).
 */

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ProviderOverride = {
  providerId?: string;
  apiKey: string;
  baseUrl?: string;
  model?: string;
};

export type ChatJsonResult<T> =
  | { ok: true; data: T; raw: string }
  | { ok: false; error: "not_configured" | "provider_error" | "invalid_output"; detail: string };

export type ChatTextResult =
  | { ok: true; text: string }
  | { ok: false; error: "not_configured" | "provider_error"; detail: string };

const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 500;

/** Normaliza la URL base al endpoint exacto de chat completions sin duplicar /v1. */
export function buildCompletionsUrl(baseUrl: string, providerId?: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, "");
  if (clean.endsWith("/chat/completions")) return clean;
  if (clean.endsWith("/messages")) return clean;
  if (
    clean === "https://generativelanguage.googleapis.com/v1beta" ||
    (providerId === "google" && clean.endsWith("/v1beta"))
  ) {
    return `${clean}/openai/chat/completions`;
  }
  if (clean.includes("api.perplexity.ai")) {
    return `${clean}/chat/completions`;
  }
  if (clean.endsWith("/v1") || clean.endsWith("/openai")) {
    return `${clean}/chat/completions`;
  }
  return `${clean}/v1/chat/completions`;
}

type ResolvedProvider = {
  kind: "openai_compat" | "anthropic";
  endpoint: string;
  token: string;
  model: string;
  providerId: string;
};

const RETIRED_OPENROUTER_MODELS: Record<string, string> = {
  "anthropic/claude-sonnet-4": "anthropic/claude-sonnet-4.5",
  "anthropic/claude-haiku-3.5": "anthropic/claude-haiku-4.5",
  "anthropic/claude-opus-4": "anthropic/claude-opus-4.5",
  "google/gemini-2.0-flash": "google/gemini-2.5-flash",
  "google/gemini-2.0-flash-001": "google/gemini-2.5-flash",
  "deepseek/deepseek-chat-v3-0324:free": "openai/gpt-4o-mini",
};

function normalizeOpenRouterModel(model: string | undefined): string {
  const m = model?.trim();
  if (!m) return "openai/gpt-4o-mini";
  return RETIRED_OPENROUTER_MODELS[m] ?? m;
}

const RETIRED_NVIDIA_MODELS: Record<string, string> = {
  "nvidia/llama-3.1-nemotron-70b": "nvidia/nemotron-3.5-lightning-30b-a3b",
  "meta/llama-3.1-405b-instruct": "nvidia/nemotron-3.5-super-vl-120b-a12b",
  "mistralai/mixtral-8x22b": "mistralai/mistral-large-4-1t-a52b",
};

function normalizeNvidiaModel(model: string | undefined): string {
  const m = model?.trim();
  if (!m) return "nvidia/nemotron-3.5-lightning-30b-a3b";
  return RETIRED_NVIDIA_MODELS[m] ?? m;
}

function normalizeGeminiModel(model: string | undefined): string {
  const m = model?.trim();
  if (!m) return "gemini-2.5-flash";
  const stripped = m.startsWith("google/") ? m.slice("google/".length) : m;
  return stripped.includes("gemini") ? stripped : "gemini-2.5-flash";
}

function resolveProvider(opts?: {
  model?: string;
  judge?: boolean;
  override?: ProviderOverride;
}): ResolvedProvider | null {
  const override = opts?.override;
  if (override?.apiKey?.trim()) {
    const token = override.apiKey.trim();
    const providerId = override.providerId || inferProviderFromBaseUrl(override.baseUrl);
    const isAnthropic =
      providerId === "anthropic" ||
      (override.baseUrl?.includes("api.anthropic.com") ?? false);

    if (isAnthropic) {
      const base = (override.baseUrl || "https://api.anthropic.com/v1").replace(/\/+$/, "");
      return {
        kind: "anthropic",
        endpoint: base.endsWith("/messages") ? base : `${base}/messages`,
        token,
        model: override.model?.trim() || "claude-sonnet-4-20250514",
        providerId: "anthropic",
      };
    }

    const baseUrl = override.baseUrl?.trim() || "https://openrouter.ai/api/v1";
    const rawModel = opts?.model?.trim() || override.model?.trim();
    const model =
      providerId === "google" || baseUrl.includes("generativelanguage.googleapis.com")
        ? normalizeGeminiModel(rawModel)
        : providerId === "openrouter"
          ? normalizeOpenRouterModel(rawModel)
          : providerId === "nvidia"
            ? normalizeNvidiaModel(rawModel)
            : rawModel || defaultModelForProvider(providerId);

    return {
      kind: "openai_compat",
      endpoint: buildCompletionsUrl(baseUrl, providerId),
      token,
      model,
      providerId,
    };
  }

  if (!isAiConfigured()) return null;

  const env = getAiEnv();
  const preferredModel =
    opts?.model?.trim() ||
    (opts?.judge
      ? (env.OPENROUTER_JUDGE_MODEL ?? env.OPENROUTER_MODEL)?.trim()
      : env.OPENROUTER_MODEL?.trim());

  if (env.OPENROUTER_API_TOKEN) {
    return {
      kind: "openai_compat",
      endpoint: buildCompletionsUrl(env.OPENROUTER_BASE_URL, "openrouter"),
      token: env.OPENROUTER_API_TOKEN.trim(),
      model: normalizeOpenRouterModel(preferredModel),
      providerId: "openrouter",
    };
  }
  if (env.NVIDIA_API_TOKEN) {
    const model = normalizeNvidiaModel(
      preferredModel && !preferredModel.includes("claude") && !preferredModel.includes("gpt")
        ? preferredModel
        : env.NVIDIA_MODEL?.trim()
    );
    return {
      kind: "openai_compat",
      endpoint: buildCompletionsUrl("https://integrate.api.nvidia.com/v1", "nvidia"),
      token: env.NVIDIA_API_TOKEN.trim(),
      model,
      providerId: "nvidia",
    };
  }
  if (env.NINEROUTER_API_TOKEN) {
    return {
      kind: "openai_compat",
      endpoint: buildCompletionsUrl("https://api.9router.ai/api", "9router"),
      token: env.NINEROUTER_API_TOKEN.trim(),
      model: preferredModel || "auto-best",
      providerId: "9router",
    };
  }
  if (env.GEMINI_API_KEY) {
    return {
      kind: "openai_compat",
      endpoint: buildCompletionsUrl("https://generativelanguage.googleapis.com/v1beta/openai", "google"),
      token: env.GEMINI_API_KEY.trim(),
      model: normalizeGeminiModel(env.GEMINI_MODEL || preferredModel),
      providerId: "google",
    };
  }
  if (env.OPENAI_API_KEY) {
    return {
      kind: "openai_compat",
      endpoint: buildCompletionsUrl("https://api.openai.com/v1", "openai"),
      token: env.OPENAI_API_KEY.trim(),
      model: env.OPENAI_MODEL?.trim() || preferredModel || "gpt-4o-mini",
      providerId: "openai",
    };
  }
  if (env.GROQ_API_KEY) {
    return {
      kind: "openai_compat",
      endpoint: buildCompletionsUrl("https://api.groq.com/openai/v1", "groq"),
      token: env.GROQ_API_KEY.trim(),
      model: env.GROQ_MODEL?.trim() || preferredModel || "llama-3.3-70b-versatile",
      providerId: "groq",
    };
  }
  if (env.DEEPSEEK_API_KEY) {
    return {
      kind: "openai_compat",
      endpoint: buildCompletionsUrl("https://api.deepseek.com/v1", "deepseek"),
      token: env.DEEPSEEK_API_KEY.trim(),
      model: env.DEEPSEEK_MODEL?.trim() || preferredModel || "deepseek-chat",
      providerId: "deepseek",
    };
  }
  if (env.ANTHROPIC_API_KEY) {
    return {
      kind: "anthropic",
      endpoint: "https://api.anthropic.com/v1/messages",
      token: env.ANTHROPIC_API_KEY.trim(),
      model: env.ANTHROPIC_MODEL?.trim() || preferredModel || "claude-sonnet-4-20250514",
      providerId: "anthropic",
    };
  }

  return null;
}

function inferProviderFromBaseUrl(baseUrl?: string): string {
  if (!baseUrl) return "openrouter";
  if (baseUrl.includes("openai.com")) return "openai";
  if (baseUrl.includes("anthropic.com")) return "anthropic";
  if (baseUrl.includes("googleapis.com")) return "google";
  if (baseUrl.includes("nvidia.com")) return "nvidia";
  if (baseUrl.includes("groq.com")) return "groq";
  if (baseUrl.includes("deepseek.com")) return "deepseek";
  if (baseUrl.includes("mistral.ai")) return "mistral";
  if (baseUrl.includes("9router.ai")) return "9router";
  return "openrouter";
}

function defaultModelForProvider(providerId: string): string {
  switch (providerId) {
    case "openai":
      return "gpt-4o-mini";
    case "anthropic":
      return "claude-sonnet-4-20250514";
    case "google":
      return "gemini-2.5-flash";
    case "nvidia":
      return "nvidia/nemotron-3.5-lightning-30b-a3b";
    case "groq":
      return "llama-3.3-70b-versatile";
    case "deepseek":
      return "deepseek-chat";
    case "mistral":
      return "mistral-small-latest";
    case "9router":
      return "auto-best";
    default:
      return "openai/gpt-4o-mini";
  }
}

export async function chatJson<T>(
  schema: z.ZodType<T>,
  messages: ChatMessage[],
  opts?: {
    model?: string;
    judge?: boolean;
    timeoutMs?: number;
    maxAttempts?: number;
    override?: ProviderOverride;
  }
): Promise<ChatJsonResult<T>> {
  const provider = resolveProvider(opts);
  if (!provider) {
    return {
      ok: false,
      error: "not_configured",
      detail: "Sin proveedor de IA configurado",
    };
  }

  const attempts = opts?.maxAttempts ?? MAX_ATTEMPTS;
  let lastDetail = "";
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const attemptMessages: ChatMessage[] =
      attempt === 1
        ? messages
        : [
            ...messages,
            {
              role: "system",
              content:
                "STRICT: tu respuesta anterior no fue JSON válido según el esquema. Responde ÚNICAMENTE el objeto JSON, sin explicaciones ni markdown.",
            },
          ];
    try {
      const raw = await callResolvedProvider(provider, attemptMessages, opts?.timeoutMs);
      const extracted = extractJson(raw);
      if (extracted === null) {
        lastDetail = `sin JSON extraíble (raw=${truncate(raw)})`;
        continue;
      }
      const parsed = schema.safeParse(extracted);
      if (!parsed.success) {
        lastDetail = `no cumple el esquema: ${parsed.error.issues
          .map((i) => i.path.join(".") + " " + i.message)
          .join("; ")} (raw=${truncate(raw)})`;
        continue;
      }
      return { ok: true, data: parsed.data, raw };
    } catch (err) {
      lastDetail = redactSecrets(err instanceof Error ? err.message : String(err));
      if (attempt < attempts) {
        await sleep(RETRY_DELAY_MS * attempt);
      }
    }
  }

  return {
    ok: false,
    error: lastDetail.includes("esquema") || lastDetail.includes("JSON")
      ? "invalid_output"
      : "provider_error",
    detail: redactSecrets(lastDetail),
  };
}

export async function chatText(
  messages: ChatMessage[],
  opts?: {
    model?: string;
    timeoutMs?: number;
    override?: ProviderOverride;
  }
): Promise<ChatTextResult> {
  const provider = resolveProvider(opts);
  if (!provider) {
    return {
      ok: false,
      error: "not_configured",
      detail: "Sin proveedor de IA configurado",
    };
  }

  try {
    const text = await callResolvedProvider(provider, messages, opts?.timeoutMs);
    return { ok: true, text };
  } catch (err) {
    return {
      ok: false,
      error: "provider_error",
      detail: redactSecrets(err instanceof Error ? err.message : String(err)),
    };
  }
}

async function callResolvedProvider(
  provider: ResolvedProvider,
  messages: ChatMessage[],
  timeoutMs = 60_000
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    if (provider.kind === "anthropic") {
      const system = messages
        .filter((m) => m.role === "system")
        .map((m) => m.content)
        .join("\n\n");
      const nonSystem = messages
        .filter((m) => m.role !== "system")
        .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

      const res = await fetch(provider.endpoint, {
        method: "POST",
        headers: {
          "x-api-key": provider.token,
          "anthropic-version": "2023-06-01",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: provider.model,
          max_tokens: 1500,
          ...(system ? { system } : {}),
          messages: nonSystem.length > 0 ? nonSystem : [{ role: "user", content: "Hola" }],
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`proveedor respondió ${res.status}: ${truncate(text)}`);
      }
      const json = (await res.json()) as {
        content?: { type?: string; text?: string }[];
      };
      const content = json.content?.find((c) => c.type === "text")?.text;
      if (typeof content !== "string" || content.length === 0) {
        throw new Error("respuesta del proveedor sin contenido");
      }
      return content;
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${provider.token}`,
      "Content-Type": "application/json",
    };
    if (provider.providerId === "openrouter") {
      headers["HTTP-Referer"] = "https://localrank.com.co";
      headers["X-Title"] = "LocalRank CRM";
    }

    let res = await fetch(provider.endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ model: provider.model, messages, max_tokens: 900 }),
      signal: controller.signal,
    });
    // Si OpenRouter o NVIDIA responden 404 (modelo retirado) o 402 (sin créditos en modelo pago), reintentar con modelos disponibles/gratis
    if ((res.status === 404 || res.status === 402) && (provider.providerId === "openrouter" || provider.providerId === "nvidia")) {
      const fallbacks =
        provider.providerId === "nvidia"
          ? ["nvidia/nemotron-3.5-lightning-30b-a3b", "google/gemma-3-12b-it"]
          : res.status === 402
          ? ["openrouter/free", "google/gemma-4-26b-a4b-it:free", "nvidia/nemotron-3.5-lightning:free"]
          : ["openai/gpt-4o-mini", "openrouter/free"];
      for (const fallbackModel of fallbacks) {
        if (provider.model === fallbackModel) continue;
        res = await fetch(provider.endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify({ model: fallbackModel, messages, max_tokens: 900 }),
          signal: controller.signal,
        });
        if (res.ok) break;
      }
    }
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`proveedor respondió ${res.status}: ${truncate(text)}`);
    }
    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = json.choices?.[0]?.message?.content;
    if (typeof content !== "string" || content.length === 0) {
      throw new Error("respuesta del proveedor sin contenido");
    }
    return content;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Extracción robusta de JSON de una respuesta de modelo:
 * 1) bloque ```json ... ``` (o ``` ... ```), 2) el texto completo,
 * 3) del primer `{` al último `}`.
 */
export function extractJson(raw: string): unknown | null {
  const candidates: string[] = [];
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) candidates.push(fence[1].trim());
  candidates.push(raw.trim());
  const first = raw.indexOf("{");
  const last = raw.lastIndexOf("}");
  if (first !== -1 && last > first) {
    candidates.push(raw.slice(first, last + 1));
  }
  for (const c of candidates) {
    try {
      return JSON.parse(c);
    } catch {
      // siguiente candidato
    }
  }
  return null;
}

function truncate(s: string, n = 300): string {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
