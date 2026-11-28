import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isAllowedAiBaseUrl, guardAiEndpoint, safeAiErrorDetail } from "@/lib/ai/security";
import { resetRateLimit } from "@/lib/rate-limit";

describe("Seguridad de IA (anti-SSRF, anti-abuso, sanitización)", () => {
  beforeEach(() => {
    resetRateLimit();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("permite solo URLs HTTPS de proveedores de IA conocidos", () => {
    expect(isAllowedAiBaseUrl("https://openrouter.ai/api/v1")).toBe(true);
    expect(isAllowedAiBaseUrl("https://integrate.api.nvidia.com/v1")).toBe(true);
    expect(isAllowedAiBaseUrl("https://generativelanguage.googleapis.com/v1beta/openai")).toBe(true);

    expect(isAllowedAiBaseUrl("http://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isAllowedAiBaseUrl("http://127.0.0.1:8080/v1")).toBe(false);
    expect(isAllowedAiBaseUrl("https://evil-attacker.example.com/v1")).toBe(false);
    expect(isAllowedAiBaseUrl("http://openrouter.ai/api/v1")).toBe(false);
  });

  it("en producción bloquea solicitudes sin Origin del mismo dominio", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const req = new Request("https://localrankcrm-livid.vercel.app/api/agent/chat", {
      method: "POST",
      headers: { host: "localrankcrm-livid.vercel.app" },
    });
    const blocked = await guardAiEndpoint(req);
    expect(blocked?.status).toBe(403);
  });

  it("en producción bloquea Origin externo y permite mismo origen hasta el rate limit", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const foreign = new Request("https://localrankcrm-livid.vercel.app/api/agent/chat", {
      method: "POST",
      headers: {
        host: "localrankcrm-livid.vercel.app",
        origin: "https://otro-sitio.com",
      },
    });
    expect((await guardAiEndpoint(foreign))?.status).toBe(403);

    const sameOrigin = new Request("https://localrankcrm-livid.vercel.app/api/agent/chat", {
      method: "POST",
      headers: {
        host: "localrankcrm-livid.vercel.app",
        origin: "https://localrankcrm-livid.vercel.app",
        "x-forwarded-for": "203.0.113.10",
      },
    });
    expect(await guardAiEndpoint(sameOrigin)).toBeNull();
  });

  it("enmascara claves API si aparecen en errores del proveedor", () => {
    const raw = "Error 401 con sk-or-v1-abcdefghijklmnopqrstuvwxyz123456 y nvapi-abcdefghijklmnopqrstuvwxyz123456";
    const safe = safeAiErrorDetail(raw);
    expect(safe).not.toContain("sk-or-v1-");
    expect(safe).not.toContain("nvapi-");
    expect(safe).toContain("[REDACTED]");
  });
});
