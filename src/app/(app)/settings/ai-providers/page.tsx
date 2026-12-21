"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, Check, AlertCircle, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { normalizeBaseUrl } from "@/lib/ai-client";

type ModelOption = {
  id: string;
  label: string;
  tier: "free" | "paid";
};

type Provider = {
  id: string;
  name: string;
  description: string;
  baseUrl: string;
  docsUrl: string;
  models: string[];
  modelOptions?: ModelOption[];
};

const OPENROUTER_MODELS: ModelOption[] = [
  // Gratis ($0)
  { id: "openrouter/free", label: "Router Gratis Automático (Gratis)", tier: "free" },
  { id: "google/gemma-4-31b-it:free", label: "Google Gemma 4 31B (Gratis)", tier: "free" },
  { id: "google/gemma-4-26b-a4b-it:free", label: "Google Gemma 4 26B (Gratis)", tier: "free" },
  { id: "nvidia/nemotron-3.5-lightning:free", label: "NVIDIA Nemotron 3.5 Lightning (Gratis)", tier: "free" },
  { id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", label: "NVIDIA Nemotron 3 Nano 30B (Gratis)", tier: "free" },
  { id: "baidu/ernie-5.5-flash-preview:free", label: "Baidu ERNIE 5.5 Flash (Gratis)", tier: "free" },
  // Pagos (con crédito)
  { id: "openai/gpt-4o-mini", label: "OpenAI GPT-4o Mini (Pago · $)", tier: "paid" },
  { id: "google/gemini-2.5-flash-lite", label: "Google Gemini 2.5 Flash Lite (Pago · $)", tier: "paid" },
  { id: "google/gemini-2.5-flash", label: "Google Gemini 2.5 Flash (Pago · $)", tier: "paid" },
  { id: "deepseek/deepseek-chat-v3.1", label: "DeepSeek V3.1 (Pago · $)", tier: "paid" },
  { id: "anthropic/claude-haiku-4.5", label: "Claude Haiku 4.5 (Pago · $)", tier: "paid" },
  { id: "openai/gpt-4.1-mini", label: "OpenAI GPT-4.1 Mini (Pago · $)", tier: "paid" },
  { id: "anthropic/claude-sonnet-4.5", label: "Claude Sonnet 4.5 (Pago · $$)", tier: "paid" },
  { id: "anthropic/claude-sonnet-4.6", label: "Claude Sonnet 4.6 (Pago · $$)", tier: "paid" },
  { id: "openai/gpt-4o", label: "OpenAI GPT-4o (Pago · $$)", tier: "paid" },
  { id: "google/gemini-2.5-pro", label: "Google Gemini 2.5 Pro (Pago · $$)", tier: "paid" },
  { id: "openrouter/auto", label: "OpenRouter Auto Router (Pago)", tier: "paid" },
];

const NVIDIA_MODELS: ModelOption[] = [
  // Gratis / Créditos de prueba NIM (ligeros y rápidos)
  { id: "nvidia/nemotron-3.5-lightning-30b-a3b", label: "Nemotron 3.5 Lightning 30B (Gratis NIM · Rápido)", tier: "free" },
  { id: "nvidia/nemotron-3.5-bolt-e4b", label: "Nemotron 3.5 Bolt E4B (Gratis NIM · Ultra rápido)", tier: "free" },
  { id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning", label: "Nemotron 3 Nano 30B Reasoning (Gratis NIM)", tier: "free" },
  { id: "google/gemma-3-12b-it", label: "Google Gemma 3 12B (Gratis NIM)", tier: "free" },
  { id: "google/gemma-3-4b-it", label: "Google Gemma 3 4B (Gratis NIM)", tier: "free" },
  { id: "minimaxai/minimax-m3.1-flash", label: "MiniMax M3.1 Flash (Gratis NIM)", tier: "free" },
  { id: "z-ai/glm-5.3-flash", label: "GLM 5.3 Flash (Gratis NIM)", tier: "free" },
  // Avanzados / Alto consumo (Pagos / Enterprise NIM)
  { id: "nvidia/nemotron-3.5-super-vl-120b-a12b", label: "Nemotron 3.5 Super 120B (Pago / Avanzado)", tier: "paid" },
  { id: "nvidia/nemotron-3-ultra-550b-a55b", label: "Nemotron 3 Ultra 550B (Pago / Enterprise)", tier: "paid" },
  { id: "mistralai/mistral-large-4-1t-a52b", label: "Mistral Large 4 1T (Pago / Enterprise)", tier: "paid" },
  { id: "moonshotai/kimi-k3.1-pro", label: "Kimi K3.1 Pro (Pago / Avanzado)", tier: "paid" },
  { id: "stepfun-ai/step-5-preview", label: "Step 5 Preview (Pago / Avanzado)", tier: "paid" },
  { id: "poolside/laguna-xs-2.1", label: "Poolside Laguna XS 2.1 (Pago / Avanzado)", tier: "paid" },
];

const AI_PROVIDERS: Provider[] = [
  {
    id: "openrouter",
    name: "OpenRouter",
    description: "Acceso unificado a modelos gratis ($0) y pagos (Claude, GPT, Gemini, DeepSeek, Gemma)",
    baseUrl: "https://openrouter.ai/api/v1",
    docsUrl: "https://openrouter.ai/docs",
    models: OPENROUTER_MODELS.map((m) => m.id),
    modelOptions: OPENROUTER_MODELS,
  },
  {
    id: "openai",
    name: "OpenAI",
    description: "GPT-4o, GPT-4o-mini, o1 y más",
    baseUrl: "https://api.openai.com/v1",
    docsUrl: "https://platform.openai.com/docs",
    models: ["gpt-4o", "gpt-4o-mini", "o1", "o1-mini"],
  },
  {
    id: "anthropic",
    name: "Anthropic (Claude)",
    description: "Modelos Claude disponibles en la API de Anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    docsUrl: "https://docs.anthropic.com",
    models: [
      "claude-fable-5-2",
      "claude-opus-5-5",
      "claude-sonnet-5-5",
      "claude-haiku-5-5",
      "claude-mythos-5-2",
      "claude-fable-5-1",
      "claude-mythos-5-1",
      "claude-fable-5",
      "claude-mythos-5",
      "claude-opus-5",
      "claude-opus-4-8",
      "claude-opus-4-7",
      "claude-opus-4-6",
      "claude-opus-4-5",
      "claude-opus-4-1",
      "claude-opus-4",
      "claude-sonnet-5",
      "claude-sonnet-4-6",
      "claude-sonnet-4-5",
      "claude-sonnet-4",
      "claude-haiku-4-5",
      "claude-sonnet-4-20250514",
      "claude-opus-4-20250514",
      "claude-haiku-3-20240307",
    ],
  },
  {
    id: "google",
    name: "Google (Gemini)",
    description: "Gemini 2.5 Pro, Flash, y modelos multimodales",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    docsUrl: "https://ai.google.dev/docs",
    models: ["gemini-2.0-flash", "gemini-2.5-flash", "gemini-2.5-pro"],
  },
  {
    id: "xai",
    name: "xAI (Grok)",
    description: "Grok-2, Grok-2-mini para conversaciones avanzadas",
    baseUrl: "https://api.x.ai/v1",
    docsUrl: "https://docs.x.ai",
    models: ["grok-2", "grok-2-mini"],
  },
  {
    id: "nvidia",
    name: "NVIDIA NIM",
    description: "Modelos Nemotron, Gemma y Mistral con créditos gratis de prueba y escala Enterprise",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    docsUrl: "https://build.nvidia.com",
    models: NVIDIA_MODELS.map((m) => m.id),
    modelOptions: NVIDIA_MODELS,
  },
  {
    id: "omnirouter",
    name: "OmniRouter",
    description: "Router inteligente multi-proveedor con failover automático",
    baseUrl: "https://api.omnirouter.ai/v1",
    docsUrl: "https://docs.omnirouter.ai",
    models: ["auto", "fast", "quality"],
  },
  {
    id: "9router",
    name: "9Router",
    description: "Enrutamiento de modelos con optimización de costos",
    baseUrl: "https://api.9router.ai/v1",
    docsUrl: "https://docs.9router.ai",
    models: ["auto-best", "auto-fast", "auto-cheap"],
  },
  {
    id: "mistral",
    name: "Mistral AI",
    description: "Mistral Large, Medium, Small — modelos europeos de alto rendimiento",
    baseUrl: "https://api.mistral.ai/v1",
    docsUrl: "https://docs.mistral.ai",
    models: ["mistral-large-latest", "mistral-medium-latest", "mistral-small-latest"],
  },
  {
    id: "perplexity",
    name: "Perplexity",
    description: "Modelos con acceso a internet en tiempo real para búsqueda",
    baseUrl: "https://api.perplexity.ai",
    docsUrl: "https://docs.perplexity.ai",
    models: ["llama-3.1-sonar-huge-128k-online", "llama-3.1-sonar-large-128k-online"],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    description: "DeepSeek-V3, DeepSeek-R1 — razonamiento avanzado",
    baseUrl: "https://api.deepseek.com/v1",
    docsUrl: "https://platform.deepseek.com/docs",
    models: ["deepseek-chat", "deepseek-reasoner"],
  },
  {
    id: "cohere",
    name: "Cohere",
    description: "Command R+, Embed — optimizados para empresas y RAG",
    baseUrl: "https://api.cohere.ai/v1",
    docsUrl: "https://docs.cohere.com",
    models: ["command-r-plus", "command-r", "command-light"],
  },
  {
    id: "groq",
    name: "Groq",
    description: "Inferencia ultra-rápida en hardware LPU: Llama, Mixtral",
    baseUrl: "https://api.groq.com/openai/v1",
    docsUrl: "https://console.groq.com/docs",
    models: ["llama-3.3-70b-versatile", "mixtral-8x7b-32768", "gemma2-9b-it"],
  },
  {
    id: "together",
    name: "Together AI",
    description: "Modelos open source a escala: Llama, CodeLlama, Qwen",
    baseUrl: "https://api.together.xyz/v1",
    docsUrl: "https://docs.together.ai",
    models: ["meta-llama/Llama-3.1-405B-Instruct-Turbo", "Qwen/Qwen2.5-72B-Instruct-Turbo"],
  },
  {
    id: "fireworks",
    name: "Fireworks AI",
    description: "Inferencia rápida de modelos open source con baja latencia",
    baseUrl: "https://api.fireworks.ai/inference/v1",
    docsUrl: "https://docs.fireworks.ai",
    models: ["accounts/fireworks/models/llama-v3p1-405b-instruct", "accounts/fireworks/models/mixtral-8x22b-instruct"],
  },
];

type ProviderConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
  enabled: boolean;
};

function buildInitialConfigs(): Record<string, ProviderConfig> {
  const initial: Record<string, ProviderConfig> = {};
  for (const p of AI_PROVIDERS) {
    initial[p.id] = {
      apiKey: "",
      baseUrl: p.baseUrl,
      model: p.models[0] ?? "",
      enabled: false,
    };
  }
  return initial;
}

export default function AIProvidersPage() {
  const [configs, setConfigs] = useState<Record<string, ProviderConfig>>(buildInitialConfigs);
  const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<Record<string, { ok: boolean; msg: string }>>({});
  const [tierFilters, setTierFilters] = useState<Record<string, "all" | "free" | "paid">>({});
  const [defaultModel, setDefaultModel] = useState("");

  // Load saved configs after mount to avoid Next.js SSR hydration mismatches
  useEffect(() => {
    try {
      const next = buildInitialConfigs();
      const stored = JSON.parse(localStorage.getItem("localrank_ai_providers") || "{}") as Record<string, ProviderConfig>;
      for (const [id, cfg] of Object.entries(stored)) {
        if (next[id] && cfg) {
          const retiredNvidia =
            id === "nvidia" &&
            (cfg.model === "nvidia/llama-3.1-nemotron-70b" ||
              cfg.model === "meta/llama-3.1-405b-instruct" ||
              cfg.model === "mistralai/mixtral-8x22b");
          next[id] = {
            ...cfg,
            apiKey: cfg.apiKey || "",
            baseUrl: normalizeBaseUrl(cfg.baseUrl || next[id].baseUrl, id),
            model: retiredNvidia ? "nvidia/nemotron-3.5-lightning-30b-a3b" : (cfg.model || next[id].model),
            enabled: Boolean(cfg.enabled),
          };
        }
      }
      setConfigs(next);
      setDefaultModel(localStorage.getItem("localrank_default_ai_model") || "");
    } catch {}
  }, []);

  function updateConfig(providerId: string, field: keyof ProviderConfig, value: string | boolean) {
    setConfigs((prev) => {
      const current = prev[providerId];
      if (!current) return prev;
      const updated = { ...current, [field]: value };
      const next = { ...prev, [providerId]: updated };
      if (field === "enabled") {
        try {
          const stored = JSON.parse(localStorage.getItem("localrank_ai_providers") || "{}") as Record<string, ProviderConfig>;
          stored[providerId] = updated;
          localStorage.setItem("localrank_ai_providers", JSON.stringify(stored));
        } catch {}
      }
      return next;
    });
    if (field === "enabled" && value === true) {
      setExpandedId(providerId);
    }
    if (field === "enabled" && value === false) {
      setExpandedId((cur) => (cur === providerId ? null : cur));
    }
  }

  function toggleKeyVisibility(providerId: string) {
    setVisibleKeys((prev) => ({ ...prev, [providerId]: !prev[providerId] }));
  }

  function handleSave(providerId: string) {
    const cfg = configs[providerId];
    if (!cfg) return;
    const normalizedCfg: ProviderConfig = {
      ...cfg,
      apiKey: cfg.apiKey.trim(),
      baseUrl: normalizeBaseUrl(cfg.baseUrl, providerId),
      model: cfg.model.trim(),
    };
    setConfigs((prev) => ({ ...prev, [providerId]: normalizedCfg }));
    // Persist to localStorage
    if (typeof window !== "undefined") {
      try {
        const stored = JSON.parse(localStorage.getItem("localrank_ai_providers") || "{}");
        stored[providerId] = normalizedCfg;
        localStorage.setItem("localrank_ai_providers", JSON.stringify(stored));
        if (normalizedCfg.enabled && normalizedCfg.model) {
          localStorage.setItem("localrank_default_ai_model", normalizedCfg.model);
          setDefaultModel(normalizedCfg.model);
        }
      } catch {}
    }
    setSaved(providerId);
    setTimeout(() => {
      setSaved(null);
    }, 1500);
  }

  async function handleTest(providerId: string) {
    const cfg = configs[providerId];
    if (!cfg?.apiKey.trim()) {
      setTestResult((prev) => ({
        ...prev,
        [providerId]: { ok: false, msg: "Ingresa una API Key primero." },
      }));
      return;
    }
    setTestingId(providerId);
    setTestResult((prev) => {
      const next = { ...prev };
      delete next[providerId];
      return next;
    });
    try {
      const res = await fetch("/api/ai/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: "Responde solo: OK" }],
          model: cfg.model.trim() || undefined,
          aiConfig: {
            providerId,
            apiKey: cfg.apiKey.trim(),
            baseUrl: normalizeBaseUrl(cfg.baseUrl, providerId),
            model: cfg.model.trim() || undefined,
          },
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        text?: string;
        error?: { message?: string };
      } | null;
      if (res.ok && data?.text) {
        setTestResult((prev) => ({
          ...prev,
          [providerId]: { ok: true, msg: `Conexión exitosa (${cfg.model || "modelo por defecto"})` },
        }));
      } else {
        setTestResult((prev) => ({
          ...prev,
          [providerId]: { ok: false, msg: data?.error?.message || `Error HTTP ${res.status}` },
        }));
      }
    } catch {
      setTestResult((prev) => ({
        ...prev,
        [providerId]: { ok: false, msg: "Error de red al probar conexión." },
      }));
    } finally {
      setTestingId(null);
    }
  }

  const enabledCount = Object.values(configs).filter((c) => c.enabled).length;

  function saveDefaultModel(model: string) {
    setDefaultModel(model);
    if (typeof window !== "undefined") localStorage.setItem("localrank_default_ai_model", model);
    setSaved("default");
    setTimeout(() => setSaved(null), 1200);
  }

  // Collect all available models from enabled providers
  const availableModels = AI_PROVIDERS.filter((p) => configs[p.id]?.enabled).flatMap((p) =>
    p.modelOptions
      ? p.modelOptions.map((opt) => ({
          provider: p.name,
          model: opt.id,
          label: opt.label,
        }))
      : p.models.map((m) => ({ provider: p.name, model: m, label: m }))
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h3 className="text-lg font-semibold">Proveedores de IA</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Configura las API keys de los proveedores de inteligencia artificial.
          El CRM usará el proveedor activo para el agente de WhatsApp, análisis y automatizaciones.
        </p>
        <div className="mt-3 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
          Seguridad: si ya configuraste tus claves en Vercel (Variables de entorno), esas claves nunca salen del servidor. Las claves que escribas aquí se guardan solo en este navegador.
        </div>
        {/* Status summary */}
        <div className="mt-3 flex flex-wrap gap-2">
          {enabledCount > 0 && (
            <span className="flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700">
              <Check className="h-3.5 w-3.5" />{enabledCount} activo{enabledCount > 1 ? "s" : ""}
            </span>
          )}
          {Object.entries(configs).filter(([, c]) => c.apiKey && !c.enabled).length > 0 && (
            <span className="flex items-center gap-1.5 rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600">
              {Object.entries(configs).filter(([, c]) => c.apiKey && !c.enabled).length} configurado{Object.entries(configs).filter(([, c]) => c.apiKey && !c.enabled).length > 1 ? "s" : ""} (inactivo)
            </span>
          )}
          <span className="text-[10px] text-muted-foreground flex items-center">{AI_PROVIDERS.length} proveedores disponibles · Gratis: Groq, DeepSeek · Premium: OpenAI, Claude, Gemini</span>
        </div>
      </div>

      {/* Default AI Model Selector */}
      <div className="rounded-lg border border-brand/30 bg-brand-tint/20 p-4">
        <h4 className="text-sm font-semibold mb-1">Modelo predeterminado</h4>
        <p className="text-xs text-muted-foreground mb-3">Elige cual modelo de IA usa el CRM para el asistente, resúmenes, y automatizaciones.</p>
        {availableModels.length > 0 ? (
          <div className="flex items-center gap-3">
            <select value={defaultModel} onChange={e => saveDefaultModel(e.target.value)} className="flex-1 rounded-md border px-3 py-2 text-sm focus:border-brand focus:outline-none">
              <option value="">Seleccionar modelo...</option>
              {availableModels.map((m, i) => <option key={i} value={m.model}>{m.label} ({m.provider})</option>)}
            </select>
            {saved === "default" && <span className="text-xs text-green-600 flex items-center gap-1"><Check className="h-3.5 w-3.5" />Guardado</span>}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-amber-700">
            <AlertCircle className="h-3.5 w-3.5" />Activa al menos un proveedor para seleccionar un modelo
          </div>
        )}
      </div>

      <div className="grid gap-4">
        {AI_PROVIDERS.map((provider) => {
          const config = configs[provider.id]!;
          const isVisible = visibleKeys[provider.id] ?? false;

          return (
            <div
              key={provider.id}
              className={`rounded-lg border p-4 transition-colors ${
                config.enabled ? "border-brand bg-brand-tint/30" : "border-border"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  className="flex-1 text-left cursor-pointer min-w-0"
                  onClick={() => setExpandedId((cur) => (cur === provider.id ? null : provider.id))}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-medium">{provider.name}</h4>
                    {config.enabled && config.apiKey && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                        <Check className="h-3 w-3" /> Activo
                      </span>
                    )}
                    {config.enabled && !config.apiKey && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                        <AlertCircle className="h-3 w-3" /> Sin API Key
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-sm text-muted-foreground">{provider.description}</p>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setExpandedId((cur) => (cur === provider.id ? null : provider.id))}
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    {expandedId === provider.id ? (
                      <>Ocultar <ChevronUp className="h-3.5 w-3.5" /></>
                    ) : (
                      <>Configurar <ChevronDown className="h-3.5 w-3.5" /></>
                    )}
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={config.enabled}
                    aria-label={`Activar ${provider.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      updateConfig(provider.id, "enabled", !config.enabled);
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                      config.enabled ? "bg-brand" : "bg-gray-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        config.enabled ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {expandedId === provider.id && (
                <div className="mt-4 space-y-3">
                  {/* API Key */}
                  <div>
                    <label className="mb-1 block text-sm font-medium">API Key</label>
                    <div className="relative">
                      <input
                        type={isVisible ? "text" : "password"}
                        value={config.apiKey}
                        onChange={(e) => updateConfig(provider.id, "apiKey", e.target.value)}
                        placeholder={`sk-... o tu clave de ${provider.name}`}
                        className="w-full rounded-md border bg-background px-3 py-2 pr-10 text-sm placeholder:text-muted-foreground focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                      />
                      <button
                        type="button"
                        onClick={() => toggleKeyVisibility(provider.id)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        {isVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Base URL */}
                  <div>
                    <label className="mb-1 block text-sm font-medium">Base URL</label>
                    <input
                      type="url"
                      value={config.baseUrl}
                      onChange={(e) => updateConfig(provider.id, "baseUrl", e.target.value)}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                    />
                  </div>

                  {/* Model */}
                  <div>
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                      <label className="text-sm font-medium">Modelo</label>
                      {provider.modelOptions && (
                        <div className="flex items-center gap-1" role="group" aria-label="Filtrar modelos por tipo">
                          {(
                            [
                              { id: "all", label: "Todos" },
                              { id: "free", label: "Gratis ($0)" },
                              { id: "paid", label: "Pagos ($)" },
                            ] as const
                          ).map((t) => {
                            const activeTier = tierFilters[provider.id] ?? "all";
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() =>
                                  setTierFilters((prev) => ({ ...prev, [provider.id]: t.id }))
                                }
                                className={`rounded-md border px-2 py-0.5 text-xs font-medium transition-colors ${
                                  activeTier === t.id
                                    ? "border-brand bg-brand text-white"
                                    : "bg-background text-muted-foreground hover:bg-accent"
                                }`}
                              >
                                {t.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {provider.id === "anthropic" ? (
                      <div className="space-y-2">
                        <select
                          aria-label="Seleccionar modelo de Claude"
                          value={provider.models.includes(config.model) ? config.model : "__custom__"}
                          onChange={(e) => {
                            updateConfig(provider.id, "model", e.target.value === "__custom__" ? "" : e.target.value);
                          }}
                          className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                        >
                          {provider.models.map((model) => (
                            <option key={model} value={model}>{model}</option>
                          ))}
                          <option value="__custom__">Otro modelo personalizado…</option>
                        </select>
                        {!provider.models.includes(config.model) && (
                          <input
                            value={config.model}
                            onChange={(e) => updateConfig(provider.id, "model", e.target.value)}
                            placeholder="ID personalizado de Claude"
                            className="w-full rounded-md border bg-background px-3 py-1.5 font-mono text-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                          />
                        )}
                      </div>
                    ) : provider.modelOptions ? (
                      <div className="space-y-2">
                        <select
                          value={
                            provider.modelOptions.some((o) => o.id === config.model)
                              ? config.model
                              : "__custom__"
                          }
                          onChange={(e) => {
                            if (e.target.value !== "__custom__") {
                              updateConfig(provider.id, "model", e.target.value);
                            }
                          }}
                          className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                        >
                          {((tierFilters[provider.id] ?? "all") === "all" ||
                            (tierFilters[provider.id] ?? "all") === "free") && (
                            <optgroup label={provider.id === "nvidia" ? "Gratis / Créditos de prueba NIM" : "Gratis ($0)"}>
                              {provider.modelOptions
                                .filter((o) => o.tier === "free")
                                .map((o) => (
                                  <option key={o.id} value={o.id}>
                                    {o.label}
                                  </option>
                                ))}
                            </optgroup>
                          )}
                          {((tierFilters[provider.id] ?? "all") === "all" ||
                            (tierFilters[provider.id] ?? "all") === "paid") && (
                            <optgroup label={provider.id === "nvidia" ? "Pagos / Enterprise (Alto consumo)" : "Pagos (con crédito)"}>
                              {provider.modelOptions
                                .filter((o) => o.tier === "paid")
                                .map((o) => (
                                  <option key={o.id} value={o.id}>
                                    {o.label}
                                  </option>
                                ))}
                            </optgroup>
                          )}
                          <option value="__custom__">Otro modelo personalizado...</option>
                        </select>
                        <input
                          value={config.model}
                          onChange={(e) => updateConfig(provider.id, "model", e.target.value)}
                          placeholder={`O escribe el ID exacto de ${provider.name}`}
                          className="w-full rounded-md border bg-background px-3 py-1.5 font-mono text-xs focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                        />
                      </div>
                    ) : (
                      <>
                        <input
                          list={`models-${provider.id}`}
                          value={config.model}
                          onChange={(e) => updateConfig(provider.id, "model", e.target.value)}
                          placeholder={provider.models[0] ?? "ID del modelo"}
                          className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                        />
                        <datalist id={`models-${provider.id}`}>
                          {provider.models.map((m) => (
                            <option key={m} value={m} />
                          ))}
                        </datalist>
                      </>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">
                      Elige un modelo gratis o pago de la lista, o escribe cualquier ID compatible.
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleSave(provider.id)}
                      className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover transition-colors"
                    >
                      {saved === provider.id ? "✓ Guardado" : "Guardar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTest(provider.id)}
                      disabled={testingId === provider.id}
                      className="inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
                    >
                      {testingId === provider.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {testingId === provider.id ? "Probando..." : "Probar conexión"}
                    </button>
                    <a
                      href={provider.docsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-brand hover:underline"
                    >
                      Ver documentación →
                    </a>
                  </div>
                  {testResult[provider.id] && (
                    <div
                      className={`rounded-md px-3 py-2 text-xs ${
                        testResult[provider.id]!.ok
                          ? "bg-green-50 text-green-700 border border-green-200"
                          : "bg-red-50 text-red-700 border border-red-200"
                      }`}
                    >
                      {testResult[provider.id]!.msg}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="rounded-lg border border-dashed p-4">
        <h4 className="font-medium">¿No encuentras tu proveedor?</h4>
        <p className="mt-1 text-sm text-muted-foreground">
          Cualquier proveedor compatible con la API de OpenAI (formato /v1/chat/completions)
          funciona. Simplemente activa "OpenRouter" o cualquier entrada y cambia la Base URL
          al endpoint de tu proveedor.
        </p>
      </div>
    </div>
  );
}
