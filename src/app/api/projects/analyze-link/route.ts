import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { z } from "zod";
import { apiError, parseBody } from "@/lib/api";
import { guardAiEndpoint } from "@/lib/ai/security";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

const bodySchema = z.object({ url: z.string().trim().url().max(2048) });
const MAX_HTML_BYTES = 1_000_000;

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = parts as [number, number, number, number];
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19));
}

function isPrivateAddress(address: string): boolean {
  const normalized = address.toLowerCase().split("%", 1)[0] || "";
  if (isIP(normalized) === 4) return isPrivateIpv4(normalized);
  if (isIP(normalized) !== 6) return true;
  if (normalized.startsWith("::ffff:")) return isPrivateIpv4(normalized.slice(7).replace(/^\[|\]$/g, ""));
  return normalized === "::" || normalized === "::1" || normalized.startsWith("fc") || normalized.startsWith("fd") || /^fe[89ab]/.test(normalized) || normalized.startsWith("ff") || normalized.startsWith("2001:db8:");
}

async function validatePublicHttpsUrl(raw: string): Promise<URL> {
  const url = new URL(raw);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("El enlace debe ser https y no incluir credenciales.");
  const hostname = url.hostname.toLowerCase();
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    throw new Error("Solo se pueden analizar sitios públicos.");
  }
  const literalIp = isIP(hostname);
  const addresses = literalIp ? [{ address: hostname }] : await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((entry) => isPrivateAddress(entry.address))) throw new Error("El enlace debe apuntar a una dirección pública.");
  return url;
}

async function fetchPublicHtml(startUrl: string): Promise<{ url: string; html: string }> {
  let current = await validatePublicHttpsUrl(startUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    for (let redirects = 0; redirects <= 4; redirects++) {
      const response = await fetch(current, {
        redirect: "manual",
        signal: controller.signal,
        headers: { Accept: "text/html,text/plain;q=0.9", "User-Agent": "LocalRank-Project-Preview/1.0" },
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get("location");
        if (!location || redirects === 4) throw new Error("El sitio redirige demasiadas veces o dio una redirección inválida.");
        current = await validatePublicHttpsUrl(new URL(location, current).toString());
        continue;
      }
      if (!response.ok) throw new Error(`El sitio respondió ${response.status}.`);
      const contentType = response.headers.get("content-type") || "";
      if (!/text\/html|text\/plain/i.test(contentType)) throw new Error("El enlace no devolvió una página HTML o texto público.");
      const reader = response.body?.getReader();
      if (!reader) throw new Error("El sitio no devolvió contenido para analizar.");
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > MAX_HTML_BYTES) { await reader.cancel(); throw new Error("La página supera el tamaño permitido para el análisis."); }
          chunks.push(value);
        }
      }
      const bytes = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      return { url: current.toString(), html: new TextDecoder().decode(bytes) };
    }
  } finally {
    clearTimeout(timeout);
  }
  throw new Error("No se pudo abrir el sitio.");
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, number: string) => String.fromCodePoint(Math.min(0x10ffff, Number(number))));
}

function extractPage(html: string) {
  const title = decodeEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || "");
  const description = decodeEntities(html.match(/<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']*)["'][^>]*>/i)?.[1] || "");
  const githubUrl = html.match(/https?:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+/i)?.[0] || "";
  const text = decodeEntities(html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|nav|footer)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|li|h[1-6]|section|article|div|main|br)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[\t\r ]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim());
  return { title, description, githubUrl, text: text.slice(0, 24_000) };
}

export async function POST(req: Request) {
  const blocked = await guardAiEndpoint(req);
  if (blocked) return blocked;
  const body = await parseBody(req, bodySchema);
  if (!body.ok) return body.response;
  try {
    const page = await fetchPublicHtml(body.data.url);
    return Response.json({ ...page, ...extractPage(page.html), html: undefined });
  } catch (error) {
    return apiError(400, "page_unavailable", error instanceof Error ? error.message : "No se pudo analizar la página.");
  }
}
