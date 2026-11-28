import { z } from "zod";

/**
 * Validación central del entorno.
 *
 * Lazy + memoizada: se evalúa en el primer uso en runtime, nunca al importar.
 * Durante `next build` no hay secretos (la imagen se construye sin ellos), así
 * que en esa fase se aceptan placeholders — los valores reales llegan al boot.
 */

const envSchema = z.object({
  APP_BASE_URL: z.string().url(),
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(16),
  ENCRYPTION_KEY: z
    .string()
    .refine((v) => Buffer.from(v, "base64").length === 32, {
      message:
        "ENCRYPTION_KEY debe ser 32 bytes en base64 (genera con: openssl rand -base64 32)",
    }),
  META_WEBHOOK_VERIFY_TOKEN: z.string().min(8),
  META_APP_SECRET: z.string().optional(),
  META_GRAPH_API_VERSION: z.string().default("v25.0"),
  META_GRAPH_BASE_URL: z.string().url().default("https://graph.facebook.com"),
  OPENROUTER_API_TOKEN: z.string().optional(),
  OPENROUTER_BASE_URL: z.string().url().default("https://openrouter.ai/api"),
  OPENROUTER_MODEL: z.string().optional(),
  OPENROUTER_JUDGE_MODEL: z.string().optional(),
  NVIDIA_API_TOKEN: z.string().optional(),
  NVIDIA_MODEL: z.string().optional(),
  NINEROUTER_API_TOKEN: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().optional(),
  DEEPSEEK_API_KEY: z.string().optional(),
  DEEPSEEK_MODEL: z.string().optional(),
  ALLOW_SIGNUP: z.string().optional(),
  AGENT_COALESCE_MS: z.coerce.number().int().min(0).default(6000),
  WA_MOCK_ENABLED: z.string().optional(),
  NODE_ENV: z.string().default("development"),
});

export type Env = z.infer<typeof envSchema>;

const BUILD_PLACEHOLDERS: Record<string, string> = {
  APP_BASE_URL: "http://localhost:3000",
  DATABASE_URL: "postgresql://build:build@localhost:5432/build",
  BETTER_AUTH_SECRET: "placeholder-build-secret",
  ENCRYPTION_KEY: Buffer.alloc(32).toString("base64"),
  META_WEBHOOK_VERIFY_TOKEN: "placeholder-verify-token",
};

let cached: Env | null = null;

export function getEnv(): Env {
  if (cached) return cached;
  const isBuild = process.env.NEXT_PHASE === "phase-production-build";
  // Los strings vacíos cuentan como ausentes: los compose/paneles suelen
  // inyectar VAR="" para opcionales y eso debe activar los defaults.
  const source = isBuild
    ? { ...BUILD_PLACEHOLDERS, ...stripEmpty(process.env) }
    : stripEmpty(process.env);
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const missing = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("\n  ");
    throw new Error(
      `Variables de entorno inválidas o faltantes:\n  ${missing}\n` +
        "Revisa .env.example para la guía de cada variable."
    );
  }
  cached = parsed.data;
  return cached;
}

function stripEmpty(env: NodeJS.ProcessEnv): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(env)) {
    if (v !== undefined && v !== "") out[k] = v;
  }
  return out;
}

/** true si el entorno de pruebas interno (mocks) está habilitado y NO es producción. */
export function isMockEnabled(): boolean {
  return (
    process.env.WA_MOCK_ENABLED === "true" &&
    process.env.NODE_ENV !== "production"
  );
}

/** true si hay proveedor de IA configurado (algún token presente y no vacío). */
export function isAiConfigured(): boolean {
  const keys = [
    process.env.OPENROUTER_API_TOKEN,
    process.env.NVIDIA_API_TOKEN,
    process.env.NINEROUTER_API_TOKEN,
    process.env.GEMINI_API_KEY,
    process.env.OPENAI_API_KEY,
    process.env.ANTHROPIC_API_KEY,
    process.env.GROQ_API_KEY,
    process.env.DEEPSEEK_API_KEY,
  ];
  return keys.some((k) => typeof k === "string" && k.trim().length > 0);
}

export type AiEnv = {
  OPENROUTER_API_TOKEN?: string;
  OPENROUTER_BASE_URL: string;
  OPENROUTER_MODEL?: string;
  OPENROUTER_JUDGE_MODEL?: string;
  NVIDIA_API_TOKEN?: string;
  NVIDIA_MODEL?: string;
  NINEROUTER_API_TOKEN?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_MODEL?: string;
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  DEEPSEEK_API_KEY?: string;
  DEEPSEEK_MODEL?: string;
};

/**
 * Lee solo variables de IA sin exigir DATABASE_URL/WhatsApp/Auth.
 * Evita que rutas de IA fallen cuando el CRM corre sin base de datos.
 */
export function getAiEnv(): AiEnv {
  const clean = stripEmpty(process.env);
  return {
    OPENROUTER_API_TOKEN: clean.OPENROUTER_API_TOKEN,
    OPENROUTER_BASE_URL: clean.OPENROUTER_BASE_URL || "https://openrouter.ai/api",
    OPENROUTER_MODEL: clean.OPENROUTER_MODEL,
    OPENROUTER_JUDGE_MODEL: clean.OPENROUTER_JUDGE_MODEL,
    NVIDIA_API_TOKEN: clean.NVIDIA_API_TOKEN,
    NVIDIA_MODEL: clean.NVIDIA_MODEL,
    NINEROUTER_API_TOKEN: clean.NINEROUTER_API_TOKEN,
    GEMINI_API_KEY: clean.GEMINI_API_KEY,
    GEMINI_MODEL: clean.GEMINI_MODEL,
    OPENAI_API_KEY: clean.OPENAI_API_KEY,
    OPENAI_MODEL: clean.OPENAI_MODEL,
    ANTHROPIC_API_KEY: clean.ANTHROPIC_API_KEY,
    ANTHROPIC_MODEL: clean.ANTHROPIC_MODEL,
    GROQ_API_KEY: clean.GROQ_API_KEY,
    GROQ_MODEL: clean.GROQ_MODEL,
    DEEPSEEK_API_KEY: clean.DEEPSEEK_API_KEY,
    DEEPSEEK_MODEL: clean.DEEPSEEK_MODEL,
  };
}
