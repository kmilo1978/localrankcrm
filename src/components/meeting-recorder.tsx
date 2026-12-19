"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2, Mic, MicOff, Sparkles, Upload, X } from "lucide-react";
import { getActiveClientAiConfig } from "@/lib/ai-client";

type Props = {
  contactName: string;
  companyName?: string;
  saveLabel?: string;
  onSaveSummary: (formattedNote: string) => void;
};

export function MeetingRecorder({
  contactName,
  companyName,
  saveLabel = "Guardar en este contacto",
  onSaveSummary,
}: Props) {
  const audioFileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [interim, setInterim] = useState("");
  const [summary, setSummary] = useState("");
  const [summarizing, setSummarizing] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedOk, setSavedOk] = useState(false);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const shouldKeepRecordingRef = useRef(false);

  useEffect(() => {
    return () => {
      shouldKeepRecordingRef.current = false;
      recognitionRef.current?.stop?.();
    };
  }, []);

  const stopRecording = useCallback(() => {
    shouldKeepRecordingRef.current = false;
    recognitionRef.current?.stop?.();
    setRecording(false);
    setInterim("");
  }, []);

  const startRecording = useCallback(() => {
    setNotice(null);
    setSavedOk(false);

    if (!consent) {
      setNotice("Primero confirma que el participante autorizó tomar notas de la reunión.");
      return;
    }

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setNotice(
        "El navegador bloquea el micrófono porque esta dirección no tiene candado (https). Mientras tanto puedes tocar el cuadro de texto y usar el micrófono de tu teclado o pegar tus notas."
      );
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setNotice(
        "Tu navegador no soporta dictado continuo. Usa Google Chrome o el micrófono de tu teclado."
      );
      return;
    }

    const recognition = new SR();
    recognition.lang = "es-CO";
    recognition.continuous = true;
    recognition.interimResults = true;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      let finalChunk = "";
      let interimChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res?.[0]?.transcript || "";
        if (res?.isFinal) {
          finalChunk += txt + " ";
        } else {
          interimChunk += txt;
        }
      }
      if (finalChunk.trim()) {
        setTranscript((prev) => `${prev}${prev && !prev.endsWith(" ") ? " " : ""}${finalChunk.trim()} `);
      }
      setInterim(interimChunk);
    };

    recognition.onerror = (e: { error?: string }) => {
      if (e?.error === "not-allowed" || e?.error === "service-not-allowed") {
        shouldKeepRecordingRef.current = false;
        setRecording(false);
        setNotice("Permiso de micrófono bloqueado. Permite el micrófono en la barra del navegador.");
      } else if (e?.error === "no-speech") {
        // Keep listening quietly
      } else {
        setNotice("Se interrumpió el micrófono. Puedes seguir escribiendo o intentar de nuevo.");
      }
    };

    recognition.onend = () => {
      setInterim("");
      if (shouldKeepRecordingRef.current) {
        try {
          recognition.start();
        } catch {
          setRecording(false);
        }
      } else {
        setRecording(false);
      }
    };

    recognitionRef.current = recognition;
    shouldKeepRecordingRef.current = true;
    try {
      recognition.start();
      setRecording(true);
    } catch {
      shouldKeepRecordingRef.current = false;
      setNotice("No se pudo iniciar el micrófono. Revisa que estés en una dirección https.");
    }
  }, [consent]);

  async function summarizeWithAi() {
    const text = transcript.trim();
    if (!text) {
      setNotice("Graba o escribe algo de la reunión antes de resumir.");
      return;
    }
    setNotice(null);
    setSummarizing(true);
    setSavedOk(false);

    try {
      const aiConfig = getActiveClientAiConfig();
      const res = await fetch("/api/ai/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [
            {
              role: "system",
              content:
                "Eres un asistente comercial de CRM. Resume la transcripción de una reunión en español de forma clara, breve y sin adornos. Usa exactamente estas 3 secciones:\nRESUMEN:\n(2-4 líneas)\nPUNTOS CLAVE:\n- ...\nPRÓXIMOS PASOS:\n- ...",
            },
            {
              role: "user",
              content: `Contacto: ${contactName}${companyName ? ` (${companyName})` : ""}\n\nNotas/Transcripción de la reunión:\n${text}`,
            },
          ],
          ...(aiConfig ? { aiConfig } : {}),
        }),
      });

      if (!res.ok) {
        throw new Error("IA no disponible");
      }
      const data = (await res.json()) as { text?: string };
      if (!data?.text?.trim()) {
        throw new Error("Respuesta vacía");
      }
      setSummary(data.text.trim());
    } catch {
      setNotice(
        "No se pudo conectar con la IA en este momento. Puedes guardar igualmente la transcripción completa en el contacto."
      );
      setSummary(`RESUMEN:\n${text.slice(0, 400)}`);
    } finally {
      setSummarizing(false);
    }
  }

  async function handleAudioFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!consent) {
      setNotice("Primero confirma que el participante autorizó procesar esta reunión.");
      return;
    }
    setNotice(null);
    setSavedOk(false);
    setUploadingAudio(true);

    try {
      const fd = new FormData();
      fd.append("audio", file);
      fd.append("contactName", contactName);
      if (companyName) fd.append("companyName", companyName);

      const res = await fetch("/api/ai/transcribe", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        transcript?: string;
        summary?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        setNotice(data?.error || "No se pudo transcribir el audio.");
        return;
      }
      setTranscript(data.transcript || "");
      setSummary(data.summary || "");
      setNotice("Audio transcrito y resumido. Revisa el texto y pulsa Guardar.");
    } catch {
      setNotice("Error de red al subir el audio. Intenta con un archivo más pequeño.");
    } finally {
      setUploadingAudio(false);
    }
  }

  function handleSaveToContact() {
    const content = (summary || transcript).trim();
    if (!content) {
      setNotice("No hay texto para guardar todavía.");
      return;
    }
    const header = `🎙️ Reunión con ${contactName}`;
    onSaveSummary(`${header}\n${content}`);
    setSavedOk(true);
    setTranscript("");
    setInterim("");
    setSummary("");
    stopRecording();
    setTimeout(() => setSavedOk(false), 3000);
  }

  if (!open) {
    return (
      <div className="mb-4">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md border border-brand/30 bg-brand/5 px-3 py-2 text-xs font-semibold text-brand hover:bg-brand/10"
        >
          <Mic className="h-3.5 w-3.5" /> Grabar reunión (Resumen IA)
        </button>
      </div>
    );
  }

  return (
    <div className="mb-4 rounded-lg border border-brand/30 bg-brand/5 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Mic className={`h-4 w-4 ${recording ? "animate-pulse text-red-600" : "text-brand"}`} />
          <h4 className="text-xs font-bold text-foreground">
            Reunión con {contactName} {recording ? "· Escuchando..." : ""}
          </h4>
        </div>
        <button
          type="button"
          onClick={() => {
            stopRecording();
            setOpen(false);
          }}
          className="rounded p-1 text-muted-foreground hover:bg-white"
          title="Cerrar grabador"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <label className="flex items-start gap-2 text-[11px] leading-snug text-foreground">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5 h-3.5 w-3.5 shrink-0"
        />
        <span>Confirmo que el participante autorizó tomar notas de voz de esta reunión (Ley 1581).</span>
      </label>

      {notice && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] leading-snug text-amber-900">
          {notice}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {!recording ? (
          <button
            type="button"
            onClick={startRecording}
            className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
          >
            <Mic className="h-3.5 w-3.5" /> Grabar en vivo
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            <MicOff className="h-3.5 w-3.5" /> Detener grabación
          </button>
        )}

        <button
          type="button"
          onClick={() => audioFileRef.current?.click()}
          disabled={uploadingAudio}
          className="inline-flex items-center gap-1.5 rounded-md border bg-white px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"
        >
          {uploadingAudio ? <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" /> : <Upload className="h-3.5 w-3.5 text-brand" />}
          {uploadingAudio ? "Transcribiendo audio..." : "Subir audio (.mp3/.m4a/.wav)"}
        </button>
        <input
          ref={audioFileRef}
          type="file"
          accept="audio/*,.mp3,.m4a,.wav,.ogg,.webm"
          onChange={(e) => void handleAudioFileUpload(e)}
          className="hidden"
        />

        <button
          type="button"
          onClick={summarizeWithAi}
          disabled={summarizing || !transcript.trim()}
          className="inline-flex items-center gap-1.5 rounded-md border bg-white px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"
        >
          {summarizing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-brand" />}
          {summarizing ? "Resumiendo..." : "Resumir con IA"}
        </button>
      </div>

      <div>
        <label className="mb-1 block text-[10px] font-semibold uppercase text-muted-foreground">
          Transcripción / notas (puedes editar o dictar con el teclado)
        </label>
        <textarea
          rows={3}
          value={`${transcript}${interim ? ` ${interim}` : ""}`.trimStart()}
          onChange={(e) => {
            setInterim("");
            setTranscript(e.target.value);
          }}
          placeholder="Al hablar aparecerá aquí el texto en tiempo real..."
          className="w-full rounded-md border bg-white px-3 py-2 text-xs text-foreground focus:border-brand focus:outline-none"
        />
      </div>

      {summary && (
        <div>
          <label className="mb-1 block text-[10px] font-semibold uppercase text-muted-foreground">
            Resumen generado (editable antes de guardar)
          </label>
          <textarea
            rows={5}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="w-full rounded-md border border-emerald-300 bg-white px-3 py-2 text-xs text-foreground focus:border-emerald-500 focus:outline-none"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleSaveToContact}
          disabled={!transcript.trim() && !summary.trim()}
          className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" /> {saveLabel}
        </button>
        {savedOk && (
          <span className="text-xs font-semibold text-emerald-700">
            Resumen guardado en las notas del contacto.
          </span>
        )}
      </div>
    </div>
  );
}
