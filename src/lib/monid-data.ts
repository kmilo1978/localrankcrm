/**
 * Utilidades puras para Monid (https://monid.ai): tipos, formato de precios,
 * formularios a partir de JSON Schema y conversión de resultados a contactos.
 * Sin dependencias de servidor: se usan en el cliente y en tests.
 */

export type MonidPrice = {
  type?: string;
  amount?: { value?: number; currency?: string };
  flatFee?: { value?: number; currency?: string };
  notes?: string[];
};

export type MonidSource = {
  provider: string;
  providerName?: string;
  endpoint: string;
  description?: string;
  score?: number;
  tags?: string[];
  price?: MonidPrice;
};

export type SchemaProp = {
  type?: string | string[];
  description?: string;
  enum?: unknown[];
  default?: unknown;
  items?: { type?: string };
  minimum?: number;
  maximum?: number;
};

export type JsonSchema = {
  type?: string;
  properties?: Record<string, SchemaProp>;
  required?: string[];
};

export type MonidInputSpec = {
  body?: JsonSchema;
  queryParams?: JsonSchema;
  pathParams?: JsonSchema;
  bodyType?: string;
};

export type FieldLocation = "body" | "queryParams" | "pathParams";

export type FormField = {
  /** Clave única del campo en el formulario: "<location>.<name>" */
  key: string;
  location: FieldLocation;
  name: string;
  kind: "string" | "number" | "boolean" | "array" | "json";
  itemKind?: "string" | "number";
  required: boolean;
  description: string;
  options?: string[];
  defaultValue?: unknown;
};

/** Categorías sugeridas: cada una lanza una búsqueda en el catálogo de Monid. */
export const MONID_CATEGORIES: { id: string; label: string; icon: string; query: string }[] = [
  { id: "maps", label: "Negocios locales (Google Maps)", icon: "📍", query: "google maps local businesses scraper" },
  { id: "linkedin", label: "LinkedIn perfiles y empresas", icon: "💼", query: "linkedin profiles and companies" },
  { id: "emails", label: "Emails y teléfonos de contacto", icon: "📧", query: "find business email and phone contact enrichment" },
  { id: "instagram", label: "Instagram", icon: "📸", query: "instagram profiles and posts" },
  { id: "facebook", label: "Facebook páginas", icon: "👍", query: "facebook pages and ads" },
  { id: "tiktok", label: "TikTok", icon: "🎵", query: "tiktok profiles and videos" },
  { id: "twitter", label: "X / Twitter", icon: "🐦", query: "twitter posts and profiles" },
  { id: "reviews", label: "Reseñas y reputación", icon: "⭐", query: "reviews and ratings of businesses" },
  { id: "website", label: "Webs y tecnologías", icon: "🌐", query: "website contact info crawler and technology detection" },
  { id: "jobs", label: "Empleos y empresas contratando", icon: "🧑‍💼", query: "job postings companies hiring" },
  { id: "news", label: "Noticias y menciones", icon: "📰", query: "news and brand mentions search" },
  { id: "seo", label: "SEO / Google Search", icon: "🔎", query: "google search results SERP" },
];

export function formatMoney(value: number | undefined, currency = "USD"): string {
  if (typeof value !== "number" || Number.isNaN(value)) return "—";
  const digits = Math.round(value * 100) / 100 === value ? 2 : 4;
  return `${value.toFixed(digits)} ${currency}`;
}

export function formatPrice(price?: MonidPrice): string {
  if (!price?.amount || typeof price.amount.value !== "number") return "Precio variable";
  const base = formatMoney(price.amount.value, price.amount.currency);
  switch (price.type) {
    case "PER_CALL":
      return `${base} por ejecución`;
    case "PER_RESULT": {
      const flat = price.flatFee?.value ? ` + ${formatMoney(price.flatFee.value, price.flatFee.currency)} fijo` : "";
      return `${base} por resultado${flat}`;
    }
    default:
      return base;
  }
}

function kindOf(prop: SchemaProp): Pick<FormField, "kind" | "itemKind"> {
  const t = Array.isArray(prop.type) ? prop.type.find((x) => x !== "null") : prop.type;
  if (t === "string") return { kind: "string" };
  if (t === "integer" || t === "number") return { kind: "number" };
  if (t === "boolean") return { kind: "boolean" };
  if (t === "array") {
    const it = prop.items?.type;
    if (it === "string") return { kind: "array", itemKind: "string" };
    if (it === "integer" || it === "number") return { kind: "array", itemKind: "number" };
  }
  return { kind: "json" };
}

/** Convierte el esquema de entrada de /v1/inspect en campos de formulario. */
export function schemaToFields(input?: MonidInputSpec): FormField[] {
  const out: FormField[] = [];
  const groups: [FieldLocation, JsonSchema | undefined][] = [
    ["pathParams", input?.pathParams],
    ["queryParams", input?.queryParams],
    ["body", input?.body],
  ];
  for (const [location, schema] of groups) {
    if (!schema?.properties) continue;
    const required = new Set(schema.required || []);
    for (const [name, prop] of Object.entries(schema.properties)) {
      out.push({
        key: `${location}.${name}`,
        location,
        name,
        ...kindOf(prop || {}),
        required: required.has(name),
        description: String(prop?.description || "").slice(0, 300),
        options: Array.isArray(prop?.enum) ? prop.enum.map(String) : undefined,
        defaultValue: prop?.default,
      });
    }
  }
  // Primero los obligatorios
  return out.sort((a, b) => Number(b.required) - Number(a.required));
}

/** Valor inicial (texto) de cada campo para el formulario. */
export function initialValue(field: FormField): string {
  const d = field.defaultValue;
  if (d === undefined || d === null) return field.kind === "boolean" ? "false" : "";
  if (Array.isArray(d)) return d.join("\n");
  if (typeof d === "object") return JSON.stringify(d);
  return String(d);
}

/**
 * Convierte los textos del formulario en el objeto `input` de /v1/run.
 * Monid espera { body?, queryParams?, pathParams? } según dónde vive cada parámetro.
 */
export function buildInput(
  fields: FormField[],
  values: Record<string, string>
): { input: Record<string, unknown>; missing: string[]; invalid: string[] } {
  const groups: Partial<Record<FieldLocation, Record<string, unknown>>> = {};
  const missing: string[] = [];
  const invalid: string[] = [];
  for (const f of fields) {
    const input = (groups[f.location] ??= {});
    const raw = (values[f.key] ?? "").trim();
    if (!raw && f.kind !== "boolean") {
      if (f.required) missing.push(f.name);
      continue;
    }
    switch (f.kind) {
      case "string":
        input[f.name] = raw;
        break;
      case "number": {
        const n = Number(raw.replace(",", "."));
        if (Number.isNaN(n)) invalid.push(f.name);
        else input[f.name] = n;
        break;
      }
      case "boolean":
        input[f.name] = raw === "true";
        break;
      case "array": {
        const parts = raw.split(/[\n,]+/).map((p) => p.trim()).filter(Boolean);
        if (f.itemKind === "number") {
          const nums = parts.map(Number);
          if (nums.some((n) => Number.isNaN(n))) invalid.push(f.name);
          else input[f.name] = nums;
        } else {
          input[f.name] = parts;
        }
        break;
      }
      default:
        try {
          input[f.name] = JSON.parse(raw);
        } catch {
          invalid.push(f.name);
        }
    }
  }
  const input: Record<string, unknown> = {};
  for (const [loc, obj] of Object.entries(groups)) {
    if (obj && Object.keys(obj).length > 0) input[loc] = obj;
  }
  return { input, missing, invalid };
}

// ───────────── Resultados → filas / contactos ─────────────

export type Row = Record<string, unknown>;

const ARRAY_KEYS = ["items", "results", "data", "output", "records", "organic_results", "places", "profiles", "people", "companies", "businesses", "posts", "elements"];

function isObject(v: unknown): v is Row {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Obtiene la lista de registros de la salida (sea cual sea el formato del proveedor). */
export function extractRows(output: unknown, depth = 0): Row[] {
  if (output == null) return [];
  if (Array.isArray(output)) {
    if (output.every(isObject)) return output as Row[];
    return output.map((v) => ({ value: v }));
  }
  if (isObject(output)) {
    for (const k of ARRAY_KEYS) {
      const v = output[k];
      if (Array.isArray(v) && v.length) return extractRows(v, depth + 1);
    }
    if (depth < 2) {
      for (const v of Object.values(output)) {
        if (Array.isArray(v) && v.length && v.every(isObject)) return v as Row[];
      }
      for (const v of Object.values(output)) {
        if (isObject(v)) {
          const inner = extractRows(v, depth + 1);
          if (inner.length > 1) return inner;
        }
      }
    }
    return [output];
  }
  return [{ value: output }];
}

function scalar(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return v.map(scalar).filter(Boolean).join(", ");
  if (isObject(v)) {
    for (const k of ["name", "title", "text", "value", "address", "url"]) {
      if (typeof v[k] === "string" && v[k]) return v[k] as string;
    }
    return "";
  }
  return "";
}

/** Aplana un nivel de objetos anidados: { location: { city } } → "location.city". */
export function flattenRow(row: Row): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(row)) {
    if (isObject(v)) {
      for (const [k2, v2] of Object.entries(v)) {
        const s = scalar(v2);
        if (s) out[`${k}.${k2}`] = s;
      }
      const whole = scalar(v);
      if (whole && !(k in out)) out[k] = whole;
    } else {
      const s = scalar(v);
      if (s) out[k] = s;
    }
  }
  return out;
}

function pick(flat: Record<string, string>, keys: string[]): string {
  const entries = Object.entries(flat).map(([k, v]) => [k.toLowerCase().replace(/[^a-z0-9.]/g, ""), v] as const);
  for (const wanted of keys) {
    const w = wanted.toLowerCase().replace(/[^a-z0-9]/g, "");
    const exact = entries.find(([k]) => k === w);
    if (exact?.[1]) return exact[1];
  }
  for (const wanted of keys) {
    const w = wanted.toLowerCase().replace(/[^a-z0-9]/g, "");
    const tail = entries.find(([k]) => k.endsWith(`.${w}`));
    if (tail?.[1]) return tail[1];
  }
  return "";
}

export type ImportedContact = {
  name: string;
  phone: string;
  email: string;
  website: string;
  category: string;
  rating: number;
  reviews: number;
  address: string;
  description: string;
};

function cleanContact(v: string): string {
  return v.replace(/^(tel|mailto|sms):/i, "").trim();
}

function num(s: string): number {
  const n = Number(String(s).replace(/[^0-9.,-]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export function rowToContact(row: Row): ImportedContact {
  const f = flattenRow(row);
  const first = pick(f, ["firstName", "first_name"]);
  const last = pick(f, ["lastName", "last_name"]);
  return {
    name:
      pick(f, ["name", "title", "fullName", "full_name", "businessName", "displayName", "companyName", "company", "username", "handle"]) ||
      [first, last].filter(Boolean).join(" "),
    phone: cleanContact(pick(f, ["phone", "phoneNumber", "phone_number", "phoneUnformatted", "telephone", "mobile", "tel", "phones"])),
    email: cleanContact(pick(f, ["email", "emails", "emailAddress", "email_address", "contactEmail", "workEmail", "businessEmail"])),
    website: pick(f, ["website", "websiteUrl", "domain", "site", "web", "url", "profileUrl", "link"]),
    category: pick(f, ["categoryName", "category", "categories", "industry", "type", "jobTitle", "headline"]),
    rating: num(pick(f, ["totalScore", "rating", "ratingValue", "stars", "score"])),
    reviews: num(pick(f, ["reviewsCount", "reviews_count", "reviews", "userRatingsTotal", "ratingCount", "followers", "followersCount"])),
    address: pick(f, ["address", "fullAddress", "street", "location", "city"]),
    description: pick(f, ["description", "about", "bio", "summary", "snippet", "headline"]),
  };
}

/** Columnas más útiles para la tabla (máx. n), según frecuencia y prioridad. */
export function pickColumns(rows: Row[], max = 6): string[] {
  const priority = ["name", "title", "fullName", "companyName", "categoryName", "category", "phone", "phoneNumber", "email", "emails", "website", "url", "address", "city", "totalScore", "rating", "reviewsCount", "username", "followersCount", "description"];
  const counts = new Map<string, number>();
  for (const r of rows.slice(0, 30)) {
    for (const k of Object.keys(flattenRow(r))) counts.set(k, (counts.get(k) || 0) + 1);
  }
  const keys = [...counts.keys()];
  const rank = (k: string) => {
    const i = priority.findIndex((p) => p.toLowerCase() === k.toLowerCase().split(".").pop());
    return i === -1 ? 999 : i;
  };
  return keys
    .sort((a, b) => rank(a) - rank(b) || (counts.get(b) || 0) - (counts.get(a) || 0))
    .slice(0, max);
}

export function rowsToCsv(rows: Row[]): string {
  const flat = rows.map(flattenRow);
  const cols = [...new Set(flat.flatMap((r) => Object.keys(r)))];
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  return [cols.map(esc).join(","), ...flat.map((r) => cols.map((c) => esc(r[c] || "")).join(","))].join("\n");
}

// ───────────── Catálogo público y rankings ─────────────

export const CATEGORY_ES: Record<string, string> = {
  "social-media": "Redes sociales",
  search: "Búsqueda y SEO",
  "lead-generation": "Generación de leads",
  web: "Herramientas web",
  ecommerce: "E-commerce",
  ai: "IA generativa",
  data: "Datos",
  crypto: "Cripto y DeFi",
  news: "Noticias",
  phone: "Teléfono y mensajería",
  compute: "Cómputo y almacenamiento",
  finance: "Finanzas",
  travel: "Viajes",
  scrapers: "Scrapers",
  email: "Email y comunicación",
};

export type RankingBoardId = "most-used-tools" | "most-called-endpoints" | "fastest-growing-endpoints" | "new-endpoints";

export const RANKING_BOARDS: { id: RankingBoardId; label: string; kind: "providers" | "endpoints"; windows: ("7d" | "30d")[] }[] = [
  { id: "most-used-tools", label: "Herramientas más usadas", kind: "providers", windows: ["7d", "30d"] },
  { id: "most-called-endpoints", label: "Fuentes más llamadas", kind: "endpoints", windows: ["7d", "30d"] },
  { id: "fastest-growing-endpoints", label: "Crecimiento más rápido", kind: "endpoints", windows: ["7d"] },
  { id: "new-endpoints", label: "Nuevas fuentes", kind: "endpoints", windows: ["7d"] },
];

export type RankingRow = {
  rank: number;
  provider: string;
  name: string;
  providerName?: string;
  endpoint?: string;
  category?: string;
  blurb?: string;
  example?: string;
  runs: number;
  wow: number | null;
  endpoints?: number;
  topEndpoint?: string;
};

export type CatalogEndpoint = {
  provider: string;
  providerDisplayName?: string;
  providerDisplayDescription?: string;
  endpoint: string;
  displayName?: string;
  displayDescription?: string;
  price?: MonidPrice;
  tags?: string[];
  categories?: string[];
};

/** 4603 → "4.603" (separador de miles siempre, también con 4 dígitos) */
export function thousands(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** 1.290.000 → "1,3 M"; 54.200 → "54 mil" */
export function compactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(".", ",")} M`;
  if (n >= 10_000) return `${Math.round(n / 1000)} mil`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(".", ",")} mil`;
  return String(n);
}

/** 0.2389 → "+24 %"; null → "Nuevo" */
export function formatGrowth(wow: number | null | undefined): string {
  if (wow === null || wow === undefined) return "Nuevo";
  const pct = Math.round(wow * 100);
  return `${pct > 0 ? "+" : ""}${pct} %`;
}

export function catalogToSource(e: CatalogEndpoint): MonidSource {
  return {
    provider: e.provider,
    providerName: e.providerDisplayName,
    endpoint: e.endpoint,
    description: e.displayDescription || e.displayName,
    price: e.price,
    tags: e.tags,
  };
}
