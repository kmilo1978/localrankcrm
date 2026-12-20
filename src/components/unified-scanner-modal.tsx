"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  BadgeCheck,
  CheckCircle2,
  CreditCard,
  ImagePlus,
  Layers,
  Loader2,
  QrCode,
  ScanLine,
  X,
  Zap,
  ZapOff,
} from "lucide-react";
import { generateId, loadFromStorage, saveToStorage } from "@/lib/local-storage";
import { normalizePhoneDigits } from "@/lib/networking-store";

type ScanMode = "card" | "qr" | "badge";

type ParsedLead = {
  name: string;
  role: string;
  company: string;
  phone: string;
  email: string;
  website: string;
  rawText: string;
  sourceLabel: string;
};

function isReadableLine(line: string): boolean {
  const letters = (line.match(/[a-zA-ZáéíóúÁÉÍÓÚñÑ0-9]/g) || []).length;
  if (letters < 3) return false;
  const ratio = letters / Math.max(1, line.replace(/\s+/g, "").length);
  return ratio >= 0.55;
}

function parseOcrText(raw: string, mode: ScanMode): ParsedLead {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.replace(/[^\p{L}\p{N}\s@.+:/_-]/gu, " ").replace(/\s+/g, " ").trim())
    .filter(isReadableLine);

  const emailMatch = raw.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const urlMatch = raw.match(/(?:https?:\/\/|www\.)[^\s,;]+/i);
  const phoneMatch = raw.match(/(?:\+?\d[\d\s().-]{6,18}\d)/);

  const email = emailMatch?.[0] || "";
  const website = urlMatch?.[0] || "";
  const phone = phoneMatch?.[0]?.trim() || "";

  const textLines = lines.filter((l) => {
    if (email && l.includes(email)) return false;
    if (website && l.includes(website)) return false;
    if (phone && l.replace(/\D/g, "").length >= 7 && l.includes(phone.slice(0, 6))) return false;
    return true;
  });

  const name = textLines[0] || "";
  const role = textLines[1] || "";
  const company = textLines[2] || "";

  return {
    name,
    role,
    company,
    phone,
    email,
    website,
    rawText: lines.join("\n"),
    sourceLabel: mode === "badge" ? "Escarapela OCR" : "Tarjeta OCR",
  };
}

function enhanceCanvasForOcr(srcCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = srcCanvas.width;
  out.height = srcCanvas.height;
  const ctx = out.getContext("2d");
  if (!ctx) return srcCanvas;
  ctx.drawImage(srcCanvas, 0, 0);
  const imgData = ctx.getImageData(0, 0, out.width, out.height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const gray = 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
    // Boost contrast strongly to cut glare and plastic reflections
    const boosted = Math.max(0, Math.min(255, (gray - 128) * 1.65 + 128));
    d[i] = boosted;
    d[i + 1] = boosted;
    d[i + 2] = boosted;
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

function cropCenterCanvas(srcCanvas: HTMLCanvasElement, mode: ScanMode): HTMLCanvasElement {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const cropW = mode === "badge" ? Math.round(w * 0.72) : Math.round(w * 0.88);
  const cropH = mode === "badge" ? Math.round(h * 0.72) : Math.round(h * 0.55);
  const sx = Math.max(0, Math.round((w - cropW) / 2));
  const sy = Math.max(0, Math.round((h - cropH) / 2));
  const out = document.createElement("canvas");
  out.width = cropW;
  out.height = cropH;
  const ctx = out.getContext("2d");
  if (!ctx) return srcCanvas;
  ctx.drawImage(srcCanvas, sx, sy, cropW, cropH, 0, 0, cropW, cropH);
  return out;
}

function canvasToCompactJpeg(canvas: HTMLCanvasElement): string {
  const maxDim = 1400;
  const scale = Math.min(1, maxDim / Math.max(canvas.width, canvas.height));
  if (scale >= 1) return canvas.toDataURL("image/jpeg", 0.85);
  const scaled = document.createElement("canvas");
  scaled.width = Math.round(canvas.width * scale);
  scaled.height = Math.round(canvas.height * scale);
  const ctx = scaled.getContext("2d");
  if (!ctx) return canvas.toDataURL("image/jpeg", 0.85);
  ctx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
  return scaled.toDataURL("image/jpeg", 0.85);
}

function parseQrPayload(data: string): ParsedLead {
  const raw = data.trim();
  if (/^BEGIN:VCARD/i.test(raw)) {
    const get = (re: RegExp) => raw.match(re)?.[1]?.trim() || "";
    return {
      name: get(/FN[^:]*:([^\r\n]+)/i),
      role: get(/TITLE[^:]*:([^\r\n]+)/i),
      company: get(/ORG[^:]*:([^\r\n]+)/i),
      phone: get(/TEL[^:]*:([^\r\n]+)/i),
      email: get(/EMAIL[^:]*:([^\r\n]+)/i),
      website: get(/URL[^:]*:([^\r\n]+)/i),
      rawText: raw,
      sourceLabel: "Código QR (vCard)",
    };
  }
  if (/wa\.me\/(\d+)/i.test(raw)) {
    const digits = raw.match(/wa\.me\/(\d+)/i)?.[1] || "";
    return {
      name: "",
      role: "",
      company: "",
      phone: digits ? `+${digits}` : "",
      email: "",
      website: raw,
      rawText: raw,
      sourceLabel: "Código QR (WhatsApp)",
    };
  }
  return {
    name: "",
    role: "",
    company: "",
    phone: "",
    email: "",
    website: /^https?:\/\//i.test(raw) ? raw : "",
    rawText: raw,
    sourceLabel: "Código QR",
  };
}

export function UnifiedScannerModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved?: (name: string) => void;
}) {
  const [mode, setMode] = useState<ScanMode>("card");
  const [batchMode, setBatchMode] = useState(false);
  const [batchCount, setBatchCount] = useState(0);
  const [torchOn, setTorchOn] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [parsed, setParsed] = useState<ParsedLead | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const qrTimerRef = useRef<number | null>(null);

  const stopCamera = useCallback(() => {
    if (qrTimerRef.current !== null) {
      window.clearInterval(qrTimerRef.current);
      qrTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setTorchOn(false);
  }, []);

  useEffect(() => {
    if (!open || parsed) {
      stopCamera();
      return;
    }

    let cancelled = false;
    async function startCamera() {
      setCameraError("");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        setCameraError("No pudimos abrir la cámara. Puedes subir una foto con el botón de galería.");
      }
    }
    void startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, parsed, stopCamera]);

  // Continuous live QR scanning when in QR mode
  useEffect(() => {
    if (!open || mode !== "qr" || parsed || cameraError) return;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    qrTimerRef.current = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || !ctx || video.readyState < 2) return;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      if (!canvas.width || !canvas.height) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height);
      if (code?.data) {
        stopCamera();
        setParsed(parseQrPayload(code.data));
      }
    }, 350);

    return () => {
      if (qrTimerRef.current !== null) {
        window.clearInterval(qrTimerRef.current);
        qrTimerRef.current = null;
      }
    };
  }, [open, mode, parsed, cameraError, stopCamera]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setStatusMsg("Tu navegador/cámara no permite controlar la linterna.");
      setTimeout(() => setStatusMsg(""), 2200);
    }
  }

  async function runOcrOnImage(source: string | HTMLCanvasElement) {
    setProcessing(true);
    setStatusMsg(mode === "badge" ? "Leyendo escarapela con IA..." : "Leyendo tarjeta con IA...");
    try {
      // 1. Prepare compact JPEG for Gemini Vision (much more accurate on glossy event badges)
      let imageDataUrl = "";
      if (typeof source === "string") {
        imageDataUrl = source;
      } else {
        imageDataUrl = canvasToCompactJpeg(source);
      }

      if (imageDataUrl.startsWith("data:image/")) {
        try {
          const aiRes = await fetch("/api/ai/ocr-card", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ imageDataUrl, mode: mode === "badge" ? "badge" : "card" }),
          });
          if (aiRes.ok) {
            const payload = (await aiRes.json()) as {
              ok?: boolean;
              data?: {
                name?: string;
                role?: string;
                company?: string;
                phone?: string;
                email?: string;
                website?: string;
                rawText?: string;
              };
            };
            if (payload?.ok && payload.data) {
              setParsed({
                name: payload.data.name || "",
                role: payload.data.role || "",
                company: payload.data.company || "",
                phone: payload.data.phone || "",
                email: payload.data.email || "",
                website: payload.data.website || "",
                rawText: payload.data.rawText || "",
                sourceLabel: mode === "badge" ? "Escarapela (IA Vision)" : "Tarjeta (IA Vision)",
              });
              setStatusMsg("");
              return;
            }
          }
        } catch {
          // Fall through to enhanced Tesseract.js
        }
      }

      // 2. Local fallback: enhanced high-contrast grayscale + clean symbol filtering
      setStatusMsg(mode === "badge" ? "Mejorando contraste y leyendo..." : "Leyendo tarjeta (modo local)...");
      const ocrInput = source instanceof HTMLCanvasElement ? enhanceCanvasForOcr(source) : source;
      const Tesseract = await import("tesseract.js");
      const res = await Tesseract.recognize(ocrInput, "spa+eng");
      const lead = parseOcrText(res.data.text || "", mode);
      setParsed(lead);
      setStatusMsg("");
    } catch {
      setStatusMsg("No se pudo leer la imagen. Intenta con más luz o más cerca.");
    } finally {
      setProcessing(false);
    }
  }

  async function captureFrame() {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    if (mode === "qr") {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imgData.data, imgData.width, imgData.height);
      if (code?.data) {
        stopCamera();
        setParsed(parseQrPayload(code.data));
      } else {
        setStatusMsg("No se detectó un código QR en el encuadre.");
        setTimeout(() => setStatusMsg(""), 2200);
      }
      return;
    }

    stopCamera();
    const cropped = cropCenterCanvas(canvas, mode);
    await runOcrOnImage(cropped);
  }

  function handleGalleryUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      if (mode === "qr") {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext("2d");
          if (!ctx) return;
          ctx.drawImage(img, 0, 0);
          const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
          if (code?.data) {
            stopCamera();
            setParsed(parseQrPayload(code.data));
          } else {
            setStatusMsg("No se encontró un código QR en la imagen.");
          }
        };
        img.src = dataUrl;
      } else {
        stopCamera();
        await runOcrOnImage(dataUrl);
      }
    };
    reader.readAsDataURL(file);
  }

  function saveParsedLead() {
    if (!parsed) return;
    const finalName = parsed.name.trim() || parsed.company.trim() || parsed.phone.trim() || parsed.email.trim();
    if (!finalName) {
      setStatusMsg("Escribe al menos el nombre, teléfono o correo.");
      return;
    }
    const today = new Date().toISOString().split("T")[0]!;
    const noteText = [
      `Captado vía ${parsed.sourceLabel}`,
      parsed.website ? `Web: ${parsed.website}` : "",
      parsed.rawText ? `Texto original:\n${parsed.rawText.slice(0, 400)}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    // 1. Contactos (dedup by email or phone)
    const contacts = loadFromStorage<Array<Record<string, unknown>>>("contacts", []);
    const normEmail = parsed.email.trim().toLowerCase();
    const normPhone = normalizePhoneDigits(parsed.phone);
    const exists = contacts.some((c) => {
      const em = normEmail && String(c.email || "").trim().toLowerCase() === normEmail;
      const ph = normPhone.length >= 7 && normalizePhoneDigits(String(c.phone || "")) === normPhone;
      return em || ph;
    });

    if (!exists) {
      saveToStorage("contacts", [
        {
          id: generateId(),
          name: finalName,
          role: parsed.role.trim(),
          company: parsed.company.trim(),
          phone: parsed.phone.trim(),
          email: parsed.email.trim(),
          image: "",
          archived: false,
          tags: [mode === "badge" ? "Escarapela" : mode === "qr" ? "QR" : "Tarjeta OCR", "Evento"],
          createdAt: today,
          customFields: parsed.website.trim()
            ? [{ id: generateId(), label: "Sitio web", value: parsed.website.trim() }]
            : [],
          notes: [{ id: generateId(), content: noteText, createdAt: today }],
          reminders: [],
        },
        ...contacts,
      ]);
    }

    // 2. Pipeline real ("leads")
    const leads = loadFromStorage<Array<Record<string, unknown>>>("leads", []);
    saveToStorage("leads", [
      {
        id: generateId(),
        name: finalName,
        company: parsed.company.trim(),
        value: "$0",
        stageId: "s1",
        source: parsed.sourceLabel,
        temperature: "warm",
        whatsapp: parsed.phone.trim(),
        email: parsed.email.trim(),
        tags: [parsed.sourceLabel],
        notes: [{ id: generateId(), content: noteText, createdAt: today }],
        reminders: [],
      },
      ...leads,
    ]);

    // 3. Automatic follow-up task
    const tasks = loadFromStorage<Array<Record<string, unknown>>>("tasks", []);
    saveToStorage("tasks", [
      {
        id: generateId(),
        title: `Seguimiento a ${finalName} (${parsed.sourceLabel})`,
        status: "pending",
        done: false,
        priority: "alta",
        dueDate: today,
        assignee: "",
        createdAt: today,
      },
      ...tasks,
    ]);

    onSaved?.(finalName);

    if (batchMode) {
      setBatchCount((c) => c + 1);
      setParsed(null);
      setStatusMsg(`✓ Guardado "${finalName}" (${batchCount + 1} en este lote)`);
      setTimeout(() => setStatusMsg(""), 2200);
    } else {
      setParsed(null);
      onClose();
    }
  }

  if (!open) return null;

  const frameClass =
    mode === "badge"
      ? "h-[360px] w-[250px] rounded-3xl"
      : mode === "qr"
        ? "h-[250px] w-[250px] rounded-3xl"
        : "h-[210px] w-[320px] max-w-[90vw] rounded-2xl";

  return (
    <div className="fixed inset-0 z-[130] flex flex-col bg-black text-white">
      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-3">
        <button
          type="button"
          onClick={() => {
            setParsed(null);
            setBatchCount(0);
            onClose();
          }}
          className="rounded-full bg-white/15 p-2 hover:bg-white/25"
          aria-label="Cerrar escáner"
        >
          <X className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => setBatchMode((b) => !b)}
          className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            batchMode ? "bg-indigo-600 text-white" : "bg-white/15 text-white/90 hover:bg-white/25"
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          Lote {batchMode && batchCount > 0 ? `(${batchCount})` : batchMode ? "ON" : "OFF"}
        </button>

        <span className="w-9" />
      </div>

      {/* Main area */}
      {!parsed ? (
        <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-4">
          <video
            ref={videoRef}
            playsInline
            muted
            className="absolute inset-0 h-full w-full object-cover opacity-80"
          />

          {/* Overlay frame */}
          <div className={`relative z-10 border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] transition-all duration-200 ${frameClass}`}>
            {processing && (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-[inherit] bg-black/50 text-xs">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span>{statusMsg || "Procesando..."}</span>
              </div>
            )}
          </div>

          <p className="relative z-10 mt-5 text-center text-xs font-medium text-white/90">
            {cameraError
              ? cameraError
              : mode === "card"
                ? "Encuadra la tarjeta de presentación y pulsa capturar"
                : mode === "badge"
                  ? "Encuadra la escarapela o credencial del evento"
                  : "Apunta al código QR para leerlo automáticamente"}
          </p>
          {statusMsg && !processing && (
            <div className="relative z-10 mt-2 rounded-full bg-white/20 px-3 py-1 text-xs backdrop-blur">
              {statusMsg}
            </div>
          )}

          {/* Bottom controls */}
          <div className="relative z-10 mt-auto w-full max-w-md pb-6 pt-5 space-y-4">
            <div className="flex items-center justify-around">
              <label className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-white/15 hover:bg-white/25" title="Subir foto">
                <ImagePlus className="h-5 w-5" />
                <input type="file" accept="image/*" onChange={handleGalleryUpload} className="hidden" />
              </label>

              <button
                type="button"
                onClick={() => void captureFrame()}
                disabled={processing}
                className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white/50 bg-white text-slate-900 shadow-lg active:scale-95 disabled:opacity-50"
                aria-label="Capturar"
              >
                <ScanLine className="h-7 w-7" />
              </button>

              <button
                type="button"
                onClick={() => void toggleTorch()}
                className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
                  torchOn ? "bg-amber-400 text-slate-900" : "bg-white/15 hover:bg-white/25"
                }`}
                title="Linterna / Flash"
              >
                {torchOn ? <Zap className="h-5 w-5" /> : <ZapOff className="h-5 w-5" />}
              </button>
            </div>

            {/* 3-in-1 Mode Selector */}
            <div className="flex items-center justify-center gap-2 overflow-x-auto px-2">
              {([
                { id: "card", label: "Tarjeta", icon: CreditCard },
                { id: "qr", label: "Código QR", icon: QrCode },
                { id: "badge", label: "Escarapela", icon: BadgeCheck },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setMode(m.id);
                    setStatusMsg("");
                  }}
                  className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                    mode === m.id ? "bg-white text-slate-900" : "bg-white/15 text-white/80 hover:bg-white/25"
                  }`}
                >
                  <m.icon className="h-3.5 w-3.5" />
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Extracted Lead Card */
        <div className="flex flex-1 items-center justify-center overflow-y-auto bg-slate-950 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-5 text-slate-900 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {parsed.sourceLabel}
              </span>
              <button
                type="button"
                onClick={() => setParsed(null)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                Reescanear
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="font-medium text-slate-600">Nombre</label>
                <input
                  value={parsed.name}
                  onChange={(e) => setParsed({ ...parsed, name: e.target.value })}
                  className="mt-0.5 w-full rounded-lg border px-3 py-2 text-sm focus:border-brand focus:outline-none"
                  placeholder="Nombre completo"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-medium text-slate-600">Cargo</label>
                  <input
                    value={parsed.role}
                    onChange={(e) => setParsed({ ...parsed, role: e.target.value })}
                    className="mt-0.5 w-full rounded-lg border px-3 py-2 text-sm focus:border-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-600">Empresa</label>
                  <input
                    value={parsed.company}
                    onChange={(e) => setParsed({ ...parsed, company: e.target.value })}
                    className="mt-0.5 w-full rounded-lg border px-3 py-2 text-sm focus:border-brand focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-medium text-slate-600">Teléfono / WhatsApp</label>
                  <input
                    value={parsed.phone}
                    onChange={(e) => setParsed({ ...parsed, phone: e.target.value })}
                    className="mt-0.5 w-full rounded-lg border px-3 py-2 text-sm focus:border-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-600">Correo</label>
                  <input
                    value={parsed.email}
                    onChange={(e) => setParsed({ ...parsed, email: e.target.value })}
                    className="mt-0.5 w-full rounded-lg border px-3 py-2 text-sm focus:border-brand focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="font-medium text-slate-600">Sitio web / Enlace</label>
                <input
                  value={parsed.website}
                  onChange={(e) => setParsed({ ...parsed, website: e.target.value })}
                  className="mt-0.5 w-full rounded-lg border px-3 py-2 text-sm focus:border-brand focus:outline-none"
                />
              </div>
            </div>

            {statusMsg && <p className="text-xs font-medium text-red-600">{statusMsg}</p>}

            <p className="text-[11px] text-slate-500">
              Se guardará en <strong>Contactos</strong>, <strong>Pipeline</strong> y creará una <strong>tarea de seguimiento</strong>.
            </p>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setParsed(null)}
                className="flex-1 rounded-xl border px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Volver a cámara
              </button>
              <button
                type="button"
                onClick={saveParsedLead}
                className="flex-1 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                {batchMode ? "Guardar y seguir" : "Guardar lead"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
