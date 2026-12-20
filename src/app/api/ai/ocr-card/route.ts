import { NextRequest, NextResponse } from "next/server";
import { guardAiEndpoint } from "@/lib/ai/security";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

const ALLOWED_MODELS = ["gemini-2.5-flash", "gemini-2.0-flash"];

export async function POST(req: NextRequest) {
  const blocked = await guardAiEndpoint(req);
  if (blocked) return blocked;

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "GEMINI_API_KEY no configurada en el servidor." },
      { status: 503 }
    );
  }

  const body = (await req.json().catch(() => null)) as {
    imageDataUrl?: string;
    mode?: "card" | "badge";
  } | null;

  const rawUrl = body?.imageDataUrl?.trim() || "";
  const match = rawUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    return NextResponse.json(
      { ok: false, error: "Imagen inválida. Envía una foto JPEG, PNG o WebP." },
      { status: 400 }
    );
  }

  const mimeType = match[1]!.toLowerCase() === "image/jpg" ? "image/jpeg" : match[1]!.toLowerCase();
  const base64Data = match[2]!;
  const isBadge = body?.mode === "badge";

  const prompt = isBadge
    ? `Lee esta ESCRAPELA / CREDENCIAL DE EVENTO (ignora reflejos, fondos, logos decorativos, códigos de barras o ruido visual).
Extrae únicamente los datos REALES legibles de la persona. Si un campo no aparece, déjalo vacío "".
Responde ÚNICAMENTE con un JSON válido (sin markdown ni texto extra):
{
  "name": "nombre completo real de la persona",
  "role": "cargo o rol (ej: Director, Speaker, Asistente)",
  "company": "empresa, marca o institución",
  "phone": "teléfono o WhatsApp si aparece",
  "email": "correo electrónico si aparece",
  "website": "sitio web o red social si aparece",
  "rawText": "texto real legible separado por saltos de línea"
}`
    : `Lee esta TARJETA DE PRESENTACIÓN (ignora reflejos, fondos y adornos).
Extrae únicamente los datos REALES legibles de la persona. Si un campo no aparece, déjalo vacío "".
Responde ÚNICAMENTE con un JSON válido (sin markdown ni texto extra):
{
  "name": "nombre completo real",
  "role": "cargo o rol",
  "company": "empresa",
  "phone": "teléfono o WhatsApp",
  "email": "correo electrónico",
  "website": "sitio web",
  "rawText": "texto real legible separado por saltos de línea"
}`;

  let lastError = "No se pudo leer la imagen con IA Vision.";
  for (const model of ALLOWED_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  { inlineData: { mimeType, data: base64Data } },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: "application/json",
            },
          }),
          cache: "no-store",
        }
      );

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        lastError = `Gemini HTTP ${res.status}: ${errText.slice(0, 140)}`;
        continue;
      }

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
      if (!rawText) continue;

      const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      const parsed = JSON.parse(cleaned) as {
        name?: string;
        role?: string;
        company?: string;
        phone?: string;
        email?: string;
        website?: string;
        rawText?: string;
      };

      return NextResponse.json({
        ok: true,
        provider: model,
        data: {
          name: String(parsed.name || "").trim(),
          role: String(parsed.role || "").trim(),
          company: String(parsed.company || "").trim(),
          phone: String(parsed.phone || "").trim(),
          email: String(parsed.email || "").trim(),
          website: String(parsed.website || "").trim(),
          rawText: String(parsed.rawText || "").trim(),
        },
      });
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  return NextResponse.json({ ok: false, error: lastError }, { status: 502 });
}
