import { NextRequest, NextResponse } from "next/server";
import { guardAiEndpoint } from "@/lib/ai/security";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 12 * 1024 * 1024; // 12 MB safe limit for inline base64
const ALLOWED_MODELS = ["gemini-2.5-flash", "gemini-2.0-flash"];

export async function POST(req: NextRequest) {
  const blocked = await guardAiEndpoint(req);
  if (blocked) return blocked;

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "Falta configurar GEMINI_API_KEY en el servidor para transcribir archivos de audio." },
      { status: 503 }
    );
  }

  const formData = await req.formData().catch(() => null);
  const file = formData?.get("audio");
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "Adjunta un archivo de audio válido (.mp3, .m4a, .wav, .ogg, .webm)." }, { status: 400 });
  }

  if (file.size === 0) {
    return NextResponse.json({ ok: false, error: "El archivo de audio está vacío." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { ok: false, error: "El audio supera 12 MB. Recórtalo o comprímelo a MP3/M4A para procesarlo." },
      { status: 413 }
    );
  }

  const contactName = String(formData?.get("contactName") || "Cliente").slice(0, 120);
  const companyName = String(formData?.get("companyName") || "").slice(0, 120);
  const arrayBuffer = await file.arrayBuffer();
  const base64Audio = Buffer.from(arrayBuffer).toString("base64");
  const mimeType = file.type && file.type.startsWith("audio/") ? file.type : "audio/mpeg";

  const prompt = `Escucha este audio de una reunión comercial con ${contactName}${companyName ? ` (${companyName})` : ""}.
Responde ÚNICAMENTE en JSON válido con esta estructura exacta (sin markdown ni texto extra):
{
  "transcript": "transcripción fiel en español de lo hablado",
  "summary": "RESUMEN:\\n(2-4 líneas claras)\\nPUNTOS CLAVE:\\n- ...\\nPRÓXIMOS PASOS:\\n- ..."
}`;

  let lastError = "No se pudo procesar el audio con Gemini.";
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
                  { inline_data: { mime_type: mimeType, data: base64Audio } },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.2,
            },
          }),
          cache: "no-store",
        }
      );

      if (!res.ok) {
        lastError = `Gemini HTTP ${res.status}`;
        continue;
      }

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
      if (!rawText.trim()) {
        lastError = "Gemini devolvió una respuesta vacía.";
        continue;
      }

      try {
        const parsed = JSON.parse(rawText) as { transcript?: string; summary?: string };
        return NextResponse.json({
          ok: true,
          transcript: String(parsed.transcript || "").trim(),
          summary: String(parsed.summary || "").trim(),
        });
      } catch {
        return NextResponse.json({
          ok: true,
          transcript: rawText.trim(),
          summary: `RESUMEN:\n${rawText.trim().slice(0, 600)}`,
        });
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Error de red con Gemini.";
    }
  }

  return NextResponse.json({ ok: false, error: lastError }, { status: 502 });
}
