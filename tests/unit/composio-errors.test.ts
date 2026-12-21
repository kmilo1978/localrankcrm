import { describe, expect, it } from "vitest";
import { explainComposioFailure, isTransientComposioError } from "@/lib/composio";

describe("explainComposioFailure", () => {
  it("usa el error interno en lugar de '1 out of 1 tools failed'", () => {
    const msg = explainComposioFailure({
      successful: false,
      error: "1 out of 1 tools failed",
      data: { results: [{ error: "Invalid pageToken: not valid", response: { error: "otro" } }] },
    });
    expect(msg).toBe("Invalid pageToken: not valid");
  });
  it("cae al error externo si no hay detalle", () => {
    expect(explainComposioFailure({ successful: false, error: "boom" })).toBe("boom");
  });
});

describe("isTransientComposioError", () => {
  it("detecta límites y errores de red", () => {
    expect(isTransientComposioError("Rate limit exceeded")).toBe(true);
    expect(isTransientComposioError("fetch failed")).toBe(true);
    expect(isTransientComposioError("Invalid pageToken")).toBe(false);
  });
});

import { parseMultipleAccountsError } from "@/lib/composio";

describe("parseMultipleAccountsError", () => {
  it("extrae las cuentas del aviso de Composio", () => {
    const msg =
      "Multiple gmail accounts connected. Specify which to use via the 'account' field: - \"gmail_holly-binge\" - \"gmail_swing-dup\" - \"gmail_vatic-overdo\"";
    expect(parseMultipleAccountsError(msg)).toEqual(["gmail_holly-binge", "gmail_swing-dup", "gmail_vatic-overdo"]);
    expect(parseMultipleAccountsError("otro error")).toEqual([]);
  });
});
