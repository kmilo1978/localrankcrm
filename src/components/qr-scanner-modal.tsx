"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, CheckCircle2, QrCode, Upload, UserPlus, X } from "lucide-react";
import {
  captureLeadLocally,
  loadNetworkingEvents,
  type NetworkingEvent,
} from "@/lib/networking-store";
import { PhoneCodeInput } from "@/components/phone-code-input";

type ParsedQr = {
  raw: string;
  name: string;
  company: string;
  phone: string;
  email: string;
  website: string;
  notes: string;
};

function parseQrContent(raw: string): ParsedQr {
  const text = raw.trim();
  const base: ParsedQr = {
    raw: text,
    name: "",
    company: "",
    phone: "",
    email: "",
    website: "",
    notes: "",
  };

  // vCard format
  if (/BEGIN:VCARD/i.test(text)) {
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      const idx = line.indexOf(":");
      if (idx === -1) continue;
      const key = line.slice(0, idx).toUpperCase();
      const val = line.slice(idx + 1).trim();
      if (!val) continue;
      if (key === "FN" && !base.name) base.name = val;
      else if (key === "N" && !base.name) base.name = val.split(";").filter(Boolean).reverse().join(" ");
      else if (key.startsWith("ORG") && !base.company) base.company = val.split(";")[0] || val;
      else if (key.startsWith("TEL") && !base.phone) base.phone = val;
      else if (key.startsWith("EMAIL") && !base.email) base.email = val;
      else if (key.startsWith("URL") && !base.website) base.website = val;
      else if (key.startsWith("TITLE") || key.startsWith("NOTE")) {
        base.notes = [base.notes, val].filter(Boolean).join(" · ");
      }
    }
    return base;
  }

  // WhatsApp URL
  if (/wa\.me\/(\d+)/i.test(text)) {
    const m = text.match(/wa\.me\/(\d+)/i);
    if (m?.[1]) base.phone = `+${m[1]}`;
    base.website = text;
    base.notes = "Captado desde QR de WhatsApp";
    return base;
  }

  // mailto:
  if (/^mailto:/i.test(text)) {
    base.email = text.replace(/^mailto:/i, "").split("?")[0] || "";
    return base;
  }

  // tel:
  if (/^tel:/i.test(text)) {
    base.phone = text.replace(/^tel:/i, "").trim();
    return base;
  }

  // URL
  if (/^https?:\/\//i.test(text)) {
    base.website = text;
    base.notes = `Enlace QR: ${text}`;
    return base;
  }

  base.notes = text;
  return base;
}

type Props = {
  open: boolean;
  onClose: () => void;
  onSaved?: (name: string) => void;
};

export function QrScannerModal({ open, onClose, onSaved }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [scanning, setScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [events, setEvents] = useState<NetworkingEvent[]>([]);
  const [eventId, setEventId] = useState("");
  const [savedMsg, setSavedMsg] = useState("");
  const [parsed, setParsed] = useState<ParsedQr | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(false);
  }, []);

  const handleDecoded = useCallback(
    (code: string) => {
      stopCamera();
      setParsed(parseQrContent(code));
      setErrorMsg("");
    },
    [stopCamera]
  );

  const startCamera = useCallback(async () => {
    setErrorMsg("");
    setSavedMsg("");
    if (typeof window === "undefined" || !window.isSecureContext) {
      setErrorMsg(
        "Para usar la cámara en vivo abre el CRM en https:// (Vercel). También puedes subir una foto del QR."
      );
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg("Tu navegador no admite cámara en vivo. Usa «Subir foto del QR».");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setScanning(true);

      const tick = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || !streamRef.current) return;
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const result = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: "dontInvert",
            });
            if (result?.data) {
              handleDecoded(result.data);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setErrorMsg("Permiso de cámara denegado o no disponible. Puedes usar «Subir foto del QR».");
      setScanning(false);
    }
  }, [handleDecoded]);

  useEffect(() => {
    if (open) {
      setEvents(loadNetworkingEvents());
      setParsed(null);
      setSavedMsg("");
      setErrorMsg("");
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [open, stopCamera]);

  async function handleImageFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErrorMsg("");
    setSavedMsg("");
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const result = jsQR(data.data, data.width, data.height, {
          inversionAttempts: "attemptBoth",
        });
        if (result?.data) {
          handleDecoded(result.data);
        } else {
          setErrorMsg("No se detectó un código QR en esa imagen. Prueba acercarla o mejorar la luz.");
        }
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setErrorMsg("No se pudo leer la imagen.");
    };
    img.src = url;
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!parsed) return;
    if (!parsed.name.trim()) {
      setErrorMsg("Escribe un nombre para guardar el contacto.");
      return;
    }
    const capture = captureLeadLocally({
      cardSlug: "qr-scanner",
      eventId: eventId || undefined,
      source: "qr",
      name: parsed.name.trim(),
      company: parsed.company.trim() || undefined,
      phone: parsed.phone.trim() || undefined,
      email: parsed.email.trim() || undefined,
      website: parsed.website.trim() || undefined,
      notes: parsed.notes.trim() || undefined,
      consentGiven: true,
    });
    setSavedMsg(
      capture.isDuplicate
        ? `Actualizado "${parsed.name}" (ya existía en Contactos).`
        : `Guardado "${parsed.name}" en Contactos y Pipeline.`
    );
    onSaved?.(parsed.name.trim());
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-3 md:p-4"
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b pb-3">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <QrCode className="h-5 w-5 text-brand" /> Escanear código QR
          </h3>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="rounded p-1 hover:bg-gray-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!parsed ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {!scanning ? (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
                >
                  <Camera className="h-4 w-4" /> Abrir cámara
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                >
                  Detener cámara
                </button>
              )}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-muted"
              >
                <Upload className="h-4 w-4" /> Subir foto QR
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleImageFile(e)}
                className="hidden"
              />
            </div>

            <div className={`relative overflow-hidden rounded-xl border bg-slate-900 ${scanning ? "block" : "hidden"}`}>
              <video ref={videoRef} playsInline muted className="max-h-72 w-full object-cover" />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-44 w-44 rounded-xl border-2 border-white/80 shadow-lg" />
              </div>
            </div>
            <canvas ref={canvasRef} className="hidden" />

            <p className="text-xs text-muted-foreground">
              Lee automáticamente tarjetas de contacto (<strong>vCard</strong>), enlaces de{" "}
              <strong>WhatsApp</strong>, correos, teléfonos y páginas web.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-3">
            <div className="rounded-lg border bg-slate-50 px-3 py-2 text-[11px] text-slate-700 break-all">
              <strong>QR detectado:</strong> {parsed.raw.slice(0, 180)}
              {parsed.raw.length > 180 ? "..." : ""}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium">Nombre *</label>
                <input
                  value={parsed.name}
                  onChange={(e) => setParsed({ ...parsed, name: e.target.value })}
                  placeholder="Nombre del contacto"
                  className="w-full rounded-md border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Empresa</label>
                <input
                  value={parsed.company}
                  onChange={(e) => setParsed({ ...parsed, company: e.target.value })}
                  className="w-full rounded-md border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Correo</label>
                <input
                  type="email"
                  value={parsed.email}
                  onChange={(e) => setParsed({ ...parsed, email: e.target.value })}
                  className="w-full rounded-md border px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium">Teléfono / WhatsApp</label>
                <PhoneCodeInput
                  value={parsed.phone}
                  onChange={(val) => setParsed({ ...parsed, phone: val })}
                  placeholder="300 000 0000"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium">Sitio web / enlace</label>
                <input
                  value={parsed.website}
                  onChange={(e) => setParsed({ ...parsed, website: e.target.value })}
                  className="w-full rounded-md border px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium">Asociar a evento (opcional)</label>
                <select
                  value={eventId}
                  onChange={(e) => setEventId(e.target.value)}
                  className="w-full rounded-md border px-3 py-2 text-sm"
                >
                  <option value="">Sin evento</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name} ({ev.date})
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium">Notas</label>
                <textarea
                  rows={2}
                  value={parsed.notes}
                  onChange={(e) => setParsed({ ...parsed, notes: e.target.value })}
                  className="w-full rounded-md border px-3 py-2 text-sm"
                />
              </div>
            </div>

            {savedMsg && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0" /> {savedMsg}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover"
              >
                <UserPlus className="h-4 w-4" /> Guardar en Contactos y Pipeline
              </button>
              <button
                type="button"
                onClick={() => {
                  setParsed(null);
                  setSavedMsg("");
                }}
                className="rounded-lg border px-3 py-2.5 text-xs font-medium hover:bg-muted"
              >
                Escanear otro
              </button>
            </div>
          </form>
        )}

        {errorMsg && (
          <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
}
