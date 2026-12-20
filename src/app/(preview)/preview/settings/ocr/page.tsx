"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Copy,
  Loader2,
  ScanLine,
  Upload,
  UserPlus,
} from "lucide-react";
import { loadFromStorage } from "@/lib/local-storage";
import {
  captureLeadLocally,
  loadNetworkingEvents,
  normalizePhoneDigits,
  type NetworkingEvent,
} from "@/lib/networking-store";
import { PhoneCodeInput } from "@/components/phone-code-input";

type ParsedCard = {
  name: string;
  company: string;
  role: string;
  phone: string;
  email: string;
  website: string;
  notes: string;
};

type ContactLite = {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
};

function parseBusinessCardText(rawText: string): ParsedCard {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 1);

  const emailMatch = rawText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const email = emailMatch ? emailMatch[0] : "";

  const webMatch = rawText.match(/(?:https?:\/\/|www\.)[^\s,;]+/i);
  const website = webMatch ? webMatch[0] : "";

  const phoneMatch = rawText.match(/(?:\+?\d[\d\s\-()]{7,18}\d)/);
  const phone = phoneMatch ? phoneMatch[0].replace(/\s+/g, " ").trim() : "";

  const nonMetaLines = lines.filter((l) => {
    const low = l.toLowerCase();
    if (email && low.includes(email.toLowerCase())) return false;
    if (website && low.includes(website.toLowerCase())) return false;
    if (phone && l.replace(/\D/g, "").length >= 7 && l.includes(phone.slice(0, 4))) return false;
    if (/^(tel|cel|whatsapp|email|correo|web|dir|dirección|direccion)[:\s]/i.test(l)) return false;
    return true;
  });

  const name = nonMetaLines[0] || "";
  const role = nonMetaLines[1] || "";
  const company = nonMetaLines[2] || "";

  return {
    name,
    company,
    role,
    phone,
    email,
    website,
    notes: role ? `Cargo: ${role}` : "",
  };
}

export default function OcrSettingsPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const [processing, setProcessing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [rawText, setRawText] = useState("");
  const [confidence, setConfidence] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const [events, setEvents] = useState<NetworkingEvent[]>([]);
  const [eventId, setEventId] = useState("");
  const [consent, setConsent] = useState(true);
  const [autoSave, setAutoSave] = useState(true);
  const [savedMsg, setSavedMsg] = useState("");
  const [duplicateContact, setDuplicateContact] = useState<ContactLite | null>(null);

  const [form, setForm] = useState<ParsedCard>({
    name: "",
    company: "",
    role: "",
    phone: "",
    email: "",
    website: "",
    notes: "",
  });

  useEffect(() => {
    setEvents(loadNetworkingEvents());
  }, []);

  // Live duplicate check against existing CRM contacts
  useEffect(() => {
    const normEmail = form.email.trim().toLowerCase();
    const normPhone = normalizePhoneDigits(form.phone);
    if (!normEmail && normPhone.length < 7) {
      setDuplicateContact(null);
      return;
    }
    const contacts = loadFromStorage<ContactLite[]>("contacts", []);
    const found = contacts.find((c) => {
      const em = normEmail && (c.email || "").trim().toLowerCase() === normEmail;
      const ph = normPhone.length >= 7 && normalizePhoneDigits(c.phone) === normPhone;
      return em || ph;
    });
    setDuplicateContact(found || null);
  }, [form.email, form.phone]);

  async function processImageFile(file: File) {
    setErrorMsg("");
    setSavedMsg("");
    setProcessing(true);
    setProgressPct(5);
    setConfidence(null);

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);

    try {
      // 1. Try Gemini Vision (/api/ai/ocr-card) first — handles glossy badges, glare & fancy fonts
      const toDataUrl = (f: File) =>
        new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            const raw = typeof reader.result === "string" ? reader.result : "";
            if (!raw) return resolve("");
            const img = new Image();
            img.onload = () => {
              const maxDim = 1400;
              const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
              const c = document.createElement("canvas");
              c.width = Math.max(1, Math.round(img.width * scale));
              c.height = Math.max(1, Math.round(img.height * scale));
              const ctx = c.getContext("2d");
              if (!ctx) return resolve(raw);
              ctx.drawImage(img, 0, 0, c.width, c.height);
              resolve(c.toDataURL("image/jpeg", 0.86));
            };
            img.onerror = () => resolve(raw);
            img.src = raw;
          };
          reader.onerror = () => resolve("");
          reader.readAsDataURL(f);
        });

      const imageDataUrl = await toDataUrl(file);
      let aiWorked = false;
      if (imageDataUrl.startsWith("data:image/")) {
        setProgressPct(40);
        try {
          const aiRes = await fetch("/api/ai/ocr-card", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ imageDataUrl, mode: "badge" }),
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
              const aiText = (payload.data.rawText || "").trim();
              setRawText(aiText);
              setConfidence(98);
              const parsedAi: ParsedCard = {
                name: payload.data.name || "",
                company: payload.data.company || "",
                role: payload.data.role || "",
                phone: payload.data.phone || "",
                email: payload.data.email || "",
                website: payload.data.website || "",
                notes: aiText ? `Texto detectado (IA Vision):\n${aiText}` : "",
              };
              setForm(parsedAi);
              setProgressPct(100);
              aiWorked = true;
              if (autoSave && parsedAi.name.trim() && (parsedAi.phone.trim() || parsedAi.email.trim()) && consent) {
                const capture = captureLeadLocally({
                  cardSlug: "ocr-scan",
                  eventId: eventId || undefined,
                  source: "direct",
                  name: parsedAi.name.trim(),
                  company: parsedAi.company.trim() || undefined,
                  phone: parsedAi.phone.trim() || undefined,
                  email: parsedAi.email.trim() || undefined,
                  website: parsedAi.website.trim() || undefined,
                  interest: parsedAi.role.trim() ? `Contacto OCR (${parsedAi.role.trim()})` : "Escarapela / Tarjeta (IA Vision)",
                  notes: parsedAi.notes.trim() || undefined,
                  consentGiven: true,
                });
                const eventName = events.find((ev) => ev.id === eventId)?.name;
                setSavedMsg(
                  capture.isDuplicate
                    ? `Guardado automático: se actualizó "${parsedAi.name}" (ya existía)${eventName ? ` en "${eventName}"` : ""}.`
                    : `Guardado automático en Contactos y Pipeline: "${parsedAi.name}"${eventName ? ` (evento: "${eventName}")` : ""}.`
                );
              }
            }
          }
        } catch {
          // Fall through to local Tesseract.js
        }
      }

      if (aiWorked) {
        return;
      }

      // 2. Local fallback: Tesseract.js with garbage-line filtering
      const Tesseract = await import("tesseract.js");
      const result = await Tesseract.recognize(file, "spa+eng", {
        logger: (m) => {
          if (m.status === "recognizing text" && typeof m.progress === "number") {
            setProgressPct(Math.round(m.progress * 100));
          }
        },
      });
      const raw = (result.data.text || "").trim();
      const cleanLines = raw
        .split(/\r?\n/)
        .map((l) => l.replace(/[^\p{L}\p{N}\s@.+:/_-]/gu, " ").replace(/\s+/g, " ").trim())
        .filter((l) => {
          const alnum = (l.match(/[a-zA-ZáéíóúÁÉÍÓÚñÑ0-9]/g) || []).length;
          return alnum >= 3 && alnum / Math.max(1, l.replace(/\s+/g, "").length) >= 0.6;
        });
      const text = cleanLines.join("\n");
      setRawText(text || raw);
      setConfidence(Math.round(result.data.confidence || 0));
      const parsed = parseBusinessCardText(text);
      setForm(parsed);
      if (!text) {
        setErrorMsg("No se detectó texto claro. Intenta con mejor iluminación o más cerca de la tarjeta/escarapela.");
      } else if (autoSave && parsed.name.trim() && (parsed.phone.trim() || parsed.email.trim()) && consent) {
        const capture = captureLeadLocally({
          cardSlug: "ocr-scan",
          eventId: eventId || undefined,
          source: "direct",
          name: parsed.name.trim(),
          company: parsed.company.trim() || undefined,
          phone: parsed.phone.trim() || undefined,
          email: parsed.email.trim() || undefined,
          website: parsed.website.trim() || undefined,
          interest: parsed.role.trim() ? `Contacto OCR (${parsed.role.trim()})` : "Tarjeta de papel (OCR)",
          notes: parsed.notes.trim() || undefined,
          consentGiven: true,
        });
        const eventName = events.find((ev) => ev.id === eventId)?.name;
        setSavedMsg(
          capture.isDuplicate
            ? `Guardado automático: se actualizó "${parsed.name}" (ya existía)${eventName ? ` en "${eventName}"` : ""}.`
            : `Guardado automático en Contactos y Pipeline: "${parsed.name}"${eventName ? ` (evento: "${eventName}")` : ""}.`
        );
      }
    } catch {
      setErrorMsg("No se pudo procesar la imagen. Verifica tu conexión (la primera vez descarga el idioma español/inglés).");
    } finally {
      setProcessing(false);
      setProgressPct(0);
    }
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      void processImageFile(file);
    }
    e.target.value = "";
  }

  function handleSaveToCrm(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    setSavedMsg("");

    if (!form.name.trim()) {
      setErrorMsg("Escribe al menos el nombre del contacto.");
      return;
    }
    if (!form.phone.trim() && !form.email.trim()) {
      setErrorMsg("Ingresa teléfono/WhatsApp o correo para evitar duplicados.");
      return;
    }

    const capture = captureLeadLocally({
      cardSlug: "ocr-scan",
      eventId: eventId || undefined,
      source: "direct",
      name: form.name.trim(),
      company: form.company.trim() || undefined,
      phone: form.phone.trim() || undefined,
      email: form.email.trim() || undefined,
      website: form.website.trim() || undefined,
      interest: form.role.trim() ? `Contacto OCR (${form.role.trim()})` : "Tarjeta de papel (OCR)",
      notes: form.notes.trim() || undefined,
      consentGiven: consent,
    });

    const eventName = events.find((ev) => ev.id === eventId)?.name;
    setSavedMsg(
      capture.isDuplicate
        ? `Contacto actualizado (ya existía, no se duplicó)${eventName ? ` y vinculado a "${eventName}"` : ""}.`
        : `Guardado en Contactos y Pipeline${eventName ? ` (evento: "${eventName}")` : ""}.`
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 pb-24 md:pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold md:text-2xl">
            <ScanLine className="h-6 w-6 text-brand" />
            Escáner OCR de tarjetas
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Toma foto o sube una tarjeta de papel: extrae los datos gratis en tu navegador, detecta duplicados y guarda directo en Contactos, Pipeline y Eventos.
          </p>
        </div>
        <Link
          href="/preview/networking"
          className="rounded-md border bg-card px-3 py-2 text-xs font-semibold hover:bg-muted"
        >
          Ir a Tarjetas, QR y Eventos
        </Link>
      </div>

      {/* Camera / Upload */}
      <div className="rounded-xl border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleInputChange}
            className="hidden"
          />
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleInputChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            disabled={processing}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
          >
            <Camera className="h-4 w-4" /> Tomar foto con cámara
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={processing}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border bg-background px-4 py-2.5 text-sm font-semibold hover:bg-muted disabled:opacity-50"
          >
            <Upload className="h-4 w-4" /> Subir imagen
          </button>
          <span className="text-xs text-muted-foreground">
            IA Vision (Gemini) + respaldo local Tesseract.js (español + inglés)
          </span>
        </div>

        <label className="flex items-start gap-2 rounded-lg border border-brand/20 bg-brand/5 px-3 py-2 text-xs text-foreground">
          <input
            type="checkbox"
            checked={autoSave}
            onChange={(e) => setAutoSave(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
          />
          <span>
            <strong>Guardar automáticamente al tomar foto o subir imagen</strong>{" "}
            <span className="text-muted-foreground">
              (si detecta nombre + teléfono o correo, evita duplicados y lo guarda solo en Contactos, Pipeline y Evento).
            </span>
          </span>
        </label>

        {processing && (
          <div className="flex items-center gap-3 rounded-lg bg-brand/5 p-3 text-sm font-medium text-brand">
            <Loader2 className="h-5 w-5 animate-spin shrink-0" />
            <span>Leyendo tarjeta... {progressPct > 0 ? `${progressPct}%` : "iniciando"}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
            {errorMsg}
          </div>
        )}

        {savedMsg && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-900">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> {savedMsg}
            </span>
            <div className="flex gap-2">
              <Link href="/preview/contacts" className="underline">
                Ver Contactos
              </Link>
              <Link href="/preview/pipeline" className="underline">
                Ver Pipeline
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Preview + Editable Form */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <div className="rounded-xl border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Imagen y texto detectado</h2>
              {confidence !== null && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    confidence >= 70
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  Confianza: {confidence}%
                </span>
              )}
            </div>

            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Tarjeta escaneada"
                className="max-h-56 w-full rounded-lg border object-contain bg-muted/30"
              />
            ) : (
              <div className="flex h-40 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">
                Aquí verás la foto de la tarjeta
              </div>
            )}

            {rawText && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-muted-foreground">Texto leído</span>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard.writeText(rawText)}
                    className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] hover:bg-muted"
                  >
                    <Copy className="h-3 w-3" /> Copiar
                  </button>
                </div>
                <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded border bg-muted/30 p-2.5 text-[11px] font-mono">
                  {rawText}
                </pre>
              </div>
            )}
          </div>
        </div>

        <form onSubmit={handleSaveToCrm} className="rounded-xl border bg-card p-4 md:p-5 space-y-3 lg:col-span-7">
          <h2 className="text-sm font-bold">Revisa y guarda en el CRM</h2>

          {duplicateContact && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <strong>Posible duplicado:</strong> ya existe{" "}
                <strong>{duplicateContact.name || "un contacto"}</strong> con este teléfono o correo.
                Al guardar, se actualizará sin crear duplicado.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Nombre *</label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ej: Juan Carlos Méndez"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Empresa</label>
              <input
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                placeholder="Ej: TechCorp"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Cargo / rol</label>
              <input
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                placeholder="Director Comercial"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Correo</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="nombre@empresa.com"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Teléfono / WhatsApp</label>
              <PhoneCodeInput
                value={form.phone}
                onChange={(val) => setForm({ ...form, phone: val })}
                placeholder="300 000 0000"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Sitio web</label>
              <input
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                placeholder="https://empresa.com"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Asociar a evento / feria (opcional)</label>
              <select
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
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
              <label className="mb-1 block text-xs font-medium">Notas adicionales</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Qué conversaron, interés, próximo paso..."
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="flex items-start gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            <span>El titular entregó su tarjeta y autoriza seguimiento comercial (Ley 1581 de 2012).</span>
          </label>

          <button
            type="submit"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover"
          >
            <UserPlus className="h-4 w-4" />
            {duplicateContact
              ? "Actualizar contacto existente (sin duplicar)"
              : "Guardar en Contactos, Pipeline y Evento"}
          </button>
        </form>
      </div>
    </div>
  );
}
