import { z } from "zod";
import { apiError, parseBody } from "@/lib/api";
import { isAiConfigured } from "@/lib/env";
import { chatText } from "@/lib/ai";
import { guardAiEndpoint, isAllowedAiBaseUrl, safeAiErrorDetail } from "@/lib/ai/security";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["system", "user", "assistant"]),
        content: z.string(),
      })
    )
    .min(1)
    .max(30),
  model: z.string().trim().min(1).optional(),
  aiConfig: z
    .object({
      providerId: z.string().optional(),
      apiKey: z.string().trim().min(1),
      baseUrl: z.string().url().optional(),
      model: z.string().optional(),
    })
    .optional(),
});

export async function GET() {
  return Response.json({ aiConfigured: isAiConfigured() });
}

export async function POST(req: Request) {
  const blocked = await guardAiEndpoint(req);
  if (blocked) return blocked;

  const body = await parseBody(req, bodySchema);
  if (!body.ok) return body.response;

  const { messages, model, aiConfig } = body.data;
  if (aiConfig?.baseUrl && !isAllowedAiBaseUrl(aiConfig.baseUrl)) {
    return apiError(400, "invalid_provider_url", "URL de proveedor de IA no permitida.");
  }
  const hasServerAi = isAiConfigured();
  const hasClientAi = Boolean(aiConfig?.apiKey);

  if (!hasServerAi && !hasClientAi) {
    return apiError(
      503,
      "ai_not_configured",
      "No hay proveedor de IA configurado."
    );
  }

  let result = hasClientAi
    ? await chatText(messages, { model, override: aiConfig })
    : await chatText(messages, { model });

  if (!result.ok && hasClientAi && hasServerAi) {
    result = await chatText(messages, { model });
  }

  if (!result.ok) {
    if (result.error === "not_configured") {
      return apiError(503, "ai_not_configured", result.detail);
    }
    return apiError(502, "ai_error", safeAiErrorDetail(result.detail));
  }

  return Response.json({ text: result.text });
}
