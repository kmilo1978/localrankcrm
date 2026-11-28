import { apiError } from "@/lib/api";
import { requireSession, UnauthorizedError } from "@/lib/auth/session";
import { isMockEnabled } from "@/lib/env";
import { checkRateLimit } from "@/lib/rate-limit";
import { redactSecrets } from "@/lib/security";

/**
 * Dominios oficiales permitidos cuando el cliente envía `aiConfig.baseUrl`.
 * Previene SSRF hacia redes internas, localhost en producción o servidores ajenos.
 */
const ALLOWED_AI_HOSTS = new Set([
  "openrouter.ai",
  "api.openai.com",
  "api.anthropic.com",
  "generativelanguage.googleapis.com",
  "integrate.api.nvidia.com",
  "api.nvidia.com",
  "api.groq.com",
  "api.deepseek.com",
  "api.mistral.ai",
  "api.perplexity.ai",
  "api.cohere.ai",
  "api.x.ai",
  "api.together.xyz",
  "api.fireworks.ai",
  "api.9router.ai",
  "api.omnirouter.ai",
]);

const AI_RATE_LIMIT = { windowMs: 5 * 60 * 1000, max: 20 };

/** Valida que `baseUrl` pertenezca a un proveedor HTTPS permitido. */
export function isAllowedAiBaseUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl || !rawUrl.trim()) return true;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (isMockEnabled() && (host === "localhost" || host === "127.0.0.1")) {
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  }
  if (parsed.protocol !== "https:") return false;
  return ALLOWED_AI_HOSTS.has(host);
}

/** Extrae IP del cliente para rate limit (compatible con Vercel x-forwarded-for). */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * Protege los endpoints públicos de IA (/api/agent/chat y /api/ai/complete):
 * 1) Opcionalmente exige sesión si REQUIRE_AUTH_FOR_AI=true.
 * 2) En producción bloquea peticiones cross-site o sin Origin/Referer del mismo dominio.
 * 3) Aplica límite de peticiones por IP para evitar vaciado de crédito.
 */
export async function guardAiEndpoint(req: Request): Promise<Response | null> {
  if (process.env.REQUIRE_AUTH_FOR_AI === "true") {
    try {
      await requireSession();
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        return apiError(401, "unauthorized", "Debes iniciar sesión para usar la IA.");
      }
      return apiError(500, "internal", "No se pudo verificar la sesión.");
    }
  }

  if (process.env.NODE_ENV === "production") {
    const fetchSite = req.headers.get("sec-fetch-site");
    if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site") {
      return apiError(403, "forbidden_origin", "Origen no autorizado.");
    }

    const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "";
    const origin = req.headers.get("origin");
    const referer = req.headers.get("referer");
    const sourceUrl = origin || referer;

    if (!sourceUrl) {
      return apiError(403, "forbidden_origin", "Solicitud externa bloqueada.");
    }
    try {
      const parsed = new URL(sourceUrl);
      const allowedHost = host.split(":")[0]?.toLowerCase();
      const sourceHost = parsed.hostname.toLowerCase();
      if (!allowedHost || sourceHost !== allowedHost) {
        return apiError(403, "forbidden_origin", "Origen no autorizado.");
      }
    } catch {
      return apiError(403, "forbidden_origin", "Origen inválido.");
    }
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`ai:${ip}`, AI_RATE_LIMIT);
  if (!rl.allowed) {
    return apiError(
      429,
      "rate_limited",
      "Demasiadas consultas de IA en poco tiempo. Espera unos minutos e intenta de nuevo."
    );
  }

  return null;
}

/** Sanitiza cualquier mensaje de error antes de enviarlo al navegador o logs. */
export function safeAiErrorDetail(detail: string): string {
  return redactSecrets(detail);
}
