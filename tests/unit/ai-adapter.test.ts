import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { buildCompletionsUrl, chatJson, chatText, extractJson } from "@/lib/ai";

describe("extractJson (extracción robusta)", () => {
  it("JSON limpio", () => {
    expect(extractJson('{"action":"none"}')).toEqual({ action: "none" });
  });

  it("bloque ```json con texto alrededor", () => {
    const raw = 'Claro, aquí está:\n```json\n{"action":"reply","text":"hola"}\n```\nEspero que sirva.';
    expect(extractJson(raw)).toEqual({ action: "reply", text: "hola" });
  });

  it("JSON incrustado en prosa (primer { al último })", () => {
    const raw = 'La acción que tomaré es {"action":"handoff","reason":"cliente"} por lo dicho.';
    expect(extractJson(raw)).toEqual({ action: "handoff", reason: "cliente" });
  });

  it("sin JSON → null", () => {
    expect(extractJson("no tengo nada que decir")).toBeNull();
  });
});

describe("chatJson (reintentos y errores tipados)", () => {
  const schema = z.object({ action: z.literal("reply"), text: z.string() });

  beforeEach(() => {
    vi.stubEnv("APP_BASE_URL", "http://localhost:3000");
    vi.stubEnv("DATABASE_URL", "postgresql://t:t@localhost:5432/t");
    vi.stubEnv("BETTER_AUTH_SECRET", "secret-de-test-suficiente");
    vi.stubEnv("ENCRYPTION_KEY", Buffer.alloc(32, 3).toString("base64"));
    vi.stubEnv("META_WEBHOOK_VERIFY_TOKEN", "verify-test");
    vi.stubEnv("OPENROUTER_API_TOKEN", "token-test");
    vi.stubEnv("OPENROUTER_MODEL", "modelo-test");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("NVIDIA_API_TOKEN", "");
    vi.stubEnv("NINEROUTER_API_TOKEN", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubEnv("DEEPSEEK_API_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  function providerResponse(content: string) {
    return new Response(
      JSON.stringify({ choices: [{ message: { content } }] }),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  }

  it("salida inválida al primer intento → reintenta con STRICT y triunfa", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(providerResponse("no soy json"))
      .mockResolvedValueOnce(providerResponse('{"action":"reply","text":"ok"}'));
    vi.stubGlobal("fetch", fetchMock);

    const result = await chatJson(schema, [{ role: "user", content: "hola" }]);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.text).toBe("ok");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // el reintento agrega la instrucción STRICT
    const secondBody = JSON.parse(fetchMock.mock.calls[1]![1]!.body as string);
    expect(JSON.stringify(secondBody.messages)).toContain("STRICT");
  });

  it("proveedor caído (500 persistente) → error tipado, jamás excepción", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response("boom", { status: 500 }))
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await chatJson(schema, [{ role: "user", content: "hola" }]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("provider_error");
    expect(fetchMock).toHaveBeenCalledTimes(3); // agotó los 3 intentos
  });

  it("salida que nunca cumple el esquema → invalid_output", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(providerResponse('{"action":"otra_cosa"}'))
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await chatJson(schema, [{ role: "user", content: "hola" }]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("invalid_output");
  });

  it("sin token → not_configured sin tocar la red", async () => {
    vi.stubEnv("OPENROUTER_API_TOKEN", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await chatJson(schema, [{ role: "user", content: "hola" }]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("not_configured");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("OPENROUTER_API_TOKEN sin OPENROUTER_MODEL → usa modelo por defecto", async () => {
    vi.stubEnv("OPENROUTER_MODEL", "");
    const fetchMock = vi.fn().mockResolvedValue(
      providerResponse('{"action":"reply","text":"ok"}')
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await chatJson(schema, [{ role: "user", content: "hola" }]);
    expect(result.ok).toBe(true);
    const body = JSON.parse(fetchMock.mock.calls[0]![1]!.body as string);
    expect(body.model).toBe("openai/gpt-4o-mini");
  });

  it("GEMINI_API_KEY sin OPENROUTER_MODEL → URL /v1beta/openai/chat/completions sin /v1 duplicado", async () => {
    vi.stubEnv("OPENROUTER_API_TOKEN", "");
    vi.stubEnv("OPENROUTER_MODEL", "");
    vi.stubEnv("GEMINI_API_KEY", "AIza-test-key");
    const fetchMock = vi.fn().mockResolvedValue(
      providerResponse('{"action":"reply","text":"hola"}')
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await chatJson(schema, [{ role: "user", content: "hola" }]);
    expect(result.ok).toBe(true);
    expect(fetchMock.mock.calls[0]![0]).toBe(
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
    );
    const body = JSON.parse(fetchMock.mock.calls[0]![1]!.body as string);
    expect(body.model).toBe("gemini-2.5-flash");
  });

  it("modelo retirado en OpenRouter (anthropic/claude-sonnet-4) → actualiza y cae a fallback si 404", async () => {
    vi.stubEnv("OPENROUTER_MODEL", "anthropic/claude-sonnet-4");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("no longer available", { status: 404 }))
      .mockResolvedValueOnce(providerResponse('{"action":"reply","text":"ok"}'));
    vi.stubGlobal("fetch", fetchMock);

    const result = await chatJson(schema, [{ role: "user", content: "hola" }]);
    expect(result.ok).toBe(true);
    const firstBody = JSON.parse(fetchMock.mock.calls[0]![1]!.body as string);
    const secondBody = JSON.parse(fetchMock.mock.calls[1]![1]!.body as string);
    expect(firstBody.model).toBe("anthropic/claude-sonnet-4.5");
    expect(secondBody.model).toBe("openai/gpt-4o-mini");
  });

  it("NVIDIA_API_TOKEN con modelo retirado → actualiza a nemotron-3.5-lightning-30b-a3b", async () => {
    vi.stubEnv("OPENROUTER_API_TOKEN", "");
    vi.stubEnv("OPENROUTER_MODEL", "");
    vi.stubEnv("NVIDIA_API_TOKEN", "nvapi-test-123");
    vi.stubEnv("NVIDIA_MODEL", "nvidia/llama-3.1-nemotron-70b");
    const fetchMock = vi.fn().mockResolvedValue(
      providerResponse('{"action":"reply","text":"ok"}')
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await chatJson(schema, [{ role: "user", content: "hola" }]);
    expect(result.ok).toBe(true);
    const body = JSON.parse(fetchMock.mock.calls[0]![1]!.body as string);
    expect(body.model).toBe("nvidia/nemotron-3.5-lightning-30b-a3b");
  });

  it("override de Anthropic usa /v1/messages y x-api-key", async () => {
    vi.stubEnv("OPENROUTER_API_TOKEN", "");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ content: [{ type: "text", text: "Respuesta Claude" }] }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await chatText([{ role: "user", content: "hola" }], {
      override: {
        providerId: "anthropic",
        apiKey: "sk-ant-test-123456",
        baseUrl: "https://api.anthropic.com/v1",
        model: "claude-sonnet-4-20250514",
      },
    });
    expect(res).toEqual({ ok: true, text: "Respuesta Claude" });
    expect(fetchMock.mock.calls[0]![0]).toBe("https://api.anthropic.com/v1/messages");
  });
});

describe("buildCompletionsUrl (normalización multi-proveedor)", () => {
  it("normaliza OpenRouter, Gemini, OpenAI y Perplexity sin duplicar /v1", () => {
    expect(buildCompletionsUrl("https://openrouter.ai/api", "openrouter")).toBe(
      "https://openrouter.ai/api/v1/chat/completions"
    );
    expect(buildCompletionsUrl("https://openrouter.ai/api/v1", "openrouter")).toBe(
      "https://openrouter.ai/api/v1/chat/completions"
    );
    expect(buildCompletionsUrl("https://generativelanguage.googleapis.com/v1beta", "google")).toBe(
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
    );
    expect(buildCompletionsUrl("https://generativelanguage.googleapis.com/v1beta/openai", "google")).toBe(
      "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
    );
    expect(buildCompletionsUrl("https://api.openai.com/v1", "openai")).toBe(
      "https://api.openai.com/v1/chat/completions"
    );
    expect(buildCompletionsUrl("https://api.perplexity.ai", "perplexity")).toBe(
      "https://api.perplexity.ai/chat/completions"
    );
  });
});
