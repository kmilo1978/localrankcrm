import { describe, expect, it } from "vitest";
import {
  buildInput,
  catalogToSource,
  compactNumber,
  formatGrowth,
  thousands,
  extractRows,
  formatPrice,
  pickColumns,
  rowToContact,
  rowsToCsv,
  schemaToFields,
} from "@/lib/monid-data";

describe("monid-data", () => {
  it("formatea precios por tipo", () => {
    expect(formatPrice({ type: "PER_CALL", amount: { value: 0.003, currency: "USD" } })).toBe("0.0030 USD por ejecución");
    expect(formatPrice({ type: "PER_RESULT", amount: { value: 0.5, currency: "USD" }, flatFee: { value: 0.1, currency: "USD" } })).toBe(
      "0.50 USD por resultado + 0.10 USD fijo"
    );
    expect(formatPrice(undefined)).toBe("Precio variable");
  });

  it("convierte JSON Schema en campos (obligatorios primero) y arma el input", () => {
    const fields = schemaToFields({
      body: {
        required: ["searchTerms"],
        properties: {
          maxItems: { type: "integer" },
          searchTerms: { type: "array", items: { type: "string" }, description: "términos" },
          deep: { type: "boolean" },
        },
      },
    });
    expect(fields.map((f) => f.name)).toEqual(["searchTerms", "maxItems", "deep"]);
    const ok = buildInput(fields, { "body.searchTerms": "dentista\nmedico, pediatra", "body.maxItems": "25", "body.deep": "true" });
    expect(ok.input).toEqual({ body: { searchTerms: ["dentista", "medico", "pediatra"], maxItems: 25, deep: true } });
    const bad = buildInput(fields, { "body.searchTerms": "", "body.maxItems": "abc", "body.deep": "false" });
    expect(bad.missing).toEqual(["searchTerms"]);
    expect(bad.invalid).toEqual(["maxItems"]);
  });

  it("separa parámetros por ubicación (queryParams/body)", () => {
    const fields = schemaToFields({
      queryParams: { required: ["q"], properties: { q: { type: "string" }, start: { type: "integer" } } },
      body: { properties: { depth: { type: "integer" } } },
    });
    const r = buildInput(fields, { "queryParams.q": "dentistas", "body.depth": "50" });
    expect(r.input).toEqual({ queryParams: { q: "dentistas" }, body: { depth: 50 } });
    expect(r.missing).toEqual([]);
  });

  it("extrae filas de distintos formatos de salida", () => {
    expect(extractRows([{ a: 1 }, { a: 2 }])).toHaveLength(2);
    expect(extractRows({ items: [{ a: 1 }] })).toEqual([{ a: 1 }]);
    expect(extractRows({ data: { results: [{ a: 1 }, { a: 2 }] } })).toHaveLength(2);
    expect(extractRows({ name: "x" })).toEqual([{ name: "x" }]);
    expect(extractRows(null)).toEqual([]);
  });

  it("mapea una fila de Google Maps a contacto", () => {
    const c = rowToContact({
      title: "Oral Studio",
      phone: "+57 312 7093687",
      website: "https://oralstudio.com.co",
      categoryName: "Clínica dental",
      totalScore: 4.9,
      reviewsCount: 924,
      address: "El Poblado, Medellín",
      emails: ["info@oralstudio.com.co"],
    });
    expect(c.name).toBe("Oral Studio");
    expect(c.email).toBe("info@oralstudio.com.co");
    expect(c.rating).toBe(4.9);
    expect(c.reviews).toBe(924);
    expect(c.category).toBe("Clínica dental");
  });

  it("mapea campos anidados (LinkedIn) y arma nombre", () => {
    const c = rowToContact({ firstName: "Ana", lastName: "Ruiz", position: { jobTitle: "CEO" }, company: { website: "acme.com" } });
    expect(c.name).toBe("Ana Ruiz");
    expect(c.category).toBe("CEO");
    expect(c.website).toBe("acme.com");
  });

  it("elige columnas y genera CSV escapado", () => {
    const rows = [{ title: 'A "x"', phone: "1", zzz: "q" }];
    expect(pickColumns(rows, 2)).toEqual(["title", "phone"]);
    expect(rowsToCsv(rows)).toContain('"A ""x"""');
  });

  it("formatea cifras del catálogo y rankings", () => {
    expect(thousands(4603)).toBe("4.603");
    expect(thousands(865)).toBe("865");
    expect(compactNumber(5_084_483)).toBe("5,1 M");
    expect(compactNumber(414_000)).toBe("414 mil");
    expect(compactNumber(950)).toBe("950");
    expect(formatGrowth(0.2389)).toBe("+24 %");
    expect(formatGrowth(-0.218)).toBe("-22 %");
    expect(formatGrowth(null)).toBe("Nuevo");
  });

  it("convierte un endpoint del catálogo en fuente ejecutable", () => {
    const src = catalogToSource({ provider: "litescrape", providerDisplayName: "Litescrape", endpoint: "/google/local", displayName: "Local", displayDescription: "Negocios locales", price: { type: "PER_CALL", amount: { value: 0.00015, currency: "USD" } } });
    expect(src).toMatchObject({ provider: "litescrape", endpoint: "/google/local", providerName: "Litescrape", description: "Negocios locales" });
  });
});
