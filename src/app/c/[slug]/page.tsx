"use client";

import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Download,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  QrCode,
  ScanLine,
  Share2,
  UserPlus,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import {
  DEFAULT_CONSENT_TEXT,
  buildVCard,
  captureLeadLocally,
  loadDigitalCards,
  normalizePhoneDigits,
  slugify,
  type DigitalCard,
} from "@/lib/networking-store";
import { QrCodeView } from "@/components/qr-code-view";
import { PhoneCodeInput } from "@/components/phone-code-input";
import { SocialIconRow } from "@/components/social-icon-row";
import { UnifiedScannerModal } from "@/components/unified-scanner-modal";

function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "LR";
}

export default function PublicDigitalCardPage() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const slug = params?.slug || "";
  const qrCode = searchParams.get("qr") || undefined;
  const nfcCode = searchParams.get("nfc") || undefined;
  const srcParam = searchParams.get("src") || searchParams.get("utm_source") || "direct";
  const source: "qr" | "nfc" | "direct" =
    srcParam === "qr" ? "qr" : srcParam === "nfc" ? "nfc" : "direct";

  const [card, setCard] = useState<DigitalCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Capture form state
  const [showForm, setShowForm] = useState(true);
  const [form, setForm] = useState({ name: "", company: "", phone: "", email: "", website: "", interest: "" });
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState("");
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(true);
  const [qrOverlayOpen, setQrOverlayOpen] = useState(false);
  const [offlineQr, setOfflineQr] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/networking/cards/${encodeURIComponent(slug)}?track=1`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          if (active && data?.ok && data.card) {
            setCard(data.card as DigitalCard);
            setLoading(false);
            return;
          }
        }
      } catch {
        // Fallback to localStorage for local testing
      }

      const localCards = loadDigitalCards();
      const found = localCards.find((c) => c.slug === slug && c.active);
      if (active) {
        if (found) {
          setCard(found);
        } else {
          setNotFound(true);
        }
        setLoading(false);
      }
    }
    if (slug) load();
    return () => {
      active = false;
    };
  }, [slug]);

  function handleDownloadVCard() {
    if (!card) return;
    // Try server endpoint first for metric tracking; fallback client blob
    const vcf = buildVCard(card);
    const blob = new Blob([vcf], { type: "text/vcard;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slugify(card.name || card.slug) || "contacto"}.vcf`;
    a.click();
    URL.revokeObjectURL(url);
    fetch(`/api/networking/cards/${encodeURIComponent(card.slug)}/vcard`).catch(() => undefined);
  }

  async function handleShare() {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: card?.name || "Tarjeta digital",
          text: `${card?.name || ""} - ${card?.company || ""}`.trim(),
          url: shareUrl,
        });
        return;
      } catch {
        // Cancelled or unavailable
      }
    }
    await navigator.clipboard.writeText(shareUrl).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleSubmitLead(e: React.FormEvent) {
    e.preventDefault();
    if (!card) return;
    setFormError("");

    if (!form.name.trim()) {
      setFormError("Por favor escribe tu nombre.");
      return;
    }
    if (!form.phone.trim() && !form.email.trim()) {
      setFormError("Escribe tu WhatsApp/teléfono o tu correo.");
      return;
    }
    if (!consent) {
      setFormError("Debes aceptar la autorización de datos para continuar.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/networking/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cardSlug: card.slug,
          qrCode,
          nfcCode,
          source,
          name: form.name.trim(),
          company: form.company.trim() || undefined,
          phone: form.phone.trim() || undefined,
          email: form.email.trim() || undefined,
          website: form.website.trim() || undefined,
          interest: form.interest.trim() || undefined,
          consentGiven: true,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error || "No se pudo enviar en línea.");
      }
      setSubmitted(true);
    } catch {
      // Safe fallback to local browser storage if offline/local
      captureLeadLocally({
        cardSlug: card.slug,
        qrCode,
        nfcCode,
        source,
        name: form.name.trim(),
        company: form.company.trim() || undefined,
        phone: form.phone.trim() || undefined,
        email: form.email.trim() || undefined,
        website: form.website.trim() || undefined,
        interest: form.interest.trim() || undefined,
        consentGiven: true,
      });
      setSubmitted(true);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
        <div className="text-sm text-slate-600">Cargando tarjeta digital...</div>
      </div>
    );
  }

  if (notFound || !card) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
        <div className="max-w-sm rounded-2xl bg-white p-6 text-center shadow-lg">
          <h1 className="text-lg font-bold text-slate-900">Tarjeta no disponible</h1>
          <p className="mt-2 text-sm text-slate-600">
            Este enlace no existe o la tarjeta fue desactivada.
          </p>
        </div>
      </div>
    );
  }

  const accent = card.primaryColor || "#00288e";
  const isDark = card.template === "oscuro";
  const isGradient = card.template === "gradiente";
  const isBrand = card.template === "marca";
  const waDigits = normalizePhoneDigits(card.whatsapp || card.phone);
  const waHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(`Hola ${card.name}, vi tu tarjeta digital y quiero más información.`)}`
    : "";

  const headerStyle = isGradient
    ? { background: `linear-gradient(135deg, ${accent} 0%, #0f172a 100%)` }
    : isBrand
      ? { backgroundColor: accent }
      : isDark
        ? { backgroundColor: "#0f172a" }
        : { backgroundColor: "#ffffff" };

  const headerTextLight = isGradient || isBrand || isDark || Boolean(card.bannerUrl);

  const socials = [
    { key: "instagram", label: "Instagram", url: card.socialLinks?.instagram },
    { key: "linkedin", label: "LinkedIn", url: card.socialLinks?.linkedin },
    { key: "facebook", label: "Facebook", url: card.socialLinks?.facebook },
    { key: "tiktok", label: "TikTok", url: card.socialLinks?.tiktok },
    { key: "x", label: "X", url: card.socialLinks?.x },
    { key: "youtube", label: "YouTube", url: card.socialLinks?.youtube },
  ].filter((s) => s.url && s.url.trim().length > 0);

  const fontClass =
    card.fontStyle === "classic"
      ? "font-serif"
      : card.fontStyle === "mono"
        ? "font-mono"
        : "font-sans";

  const shapeClass =
    card.buttonShape === "square"
      ? "rounded-md"
      : card.buttonShape === "pill"
        ? "rounded-full"
        : "rounded-xl";

  const customLinks = (card.customLinks || []).filter((l) => l.title.trim() && l.url.trim());
  const groupedLinks = customLinks.reduce<Record<string, typeof customLinks>>((acc, item) => {
    const key = (item.section || "").trim();
    if (!acc[key]) acc[key] = [];
    acc[key]!.push(item);
    return acc;
  }, {});

  const youtubeId = (() => {
    const raw = (card.youtubeUrl || "").trim();
    if (!raw) return "";
    const match = raw.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return match?.[1] || "";
  })();

  const safeEmbedSrc = (() => {
    const raw = (card.embedUrl || "").trim();
    if (!raw) return "";
    const iframeMatch = raw.match(/src=["'](https:\/\/[^"']+)["']/i);
    const candidate = iframeMatch?.[1] || (raw.startsWith("https://") ? raw : "");
    try {
      const parsed = new URL(candidate);
      return parsed.protocol === "https:" ? parsed.toString() : "";
    } catch {
      return "";
    }
  })();

  const wrapperStyle = card.backgroundUrl
    ? {
        backgroundImage: `linear-gradient(rgba(15,23,42,0.35), rgba(15,23,42,0.55)), url(${card.backgroundUrl})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }
    : undefined;

  return (
    <div
      className={`min-h-screen px-4 pt-6 pb-28 ${fontClass} ${isDark ? "bg-slate-950" : "bg-slate-100"}`}
      style={wrapperStyle}
    >
      <div className="mx-auto w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-xl border border-slate-200">
        {/* Top Hero (with optional cover banner like Lynqu) */}
        <div
          className="relative px-6 pb-6 pt-8 text-center"
          style={
            card.bannerUrl
              ? {
                  backgroundImage: `linear-gradient(to bottom, rgba(15,23,42,0.2), rgba(15,23,42,0.72)), url(${card.bannerUrl})`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }
              : headerStyle
          }
        >
          {card.logoUrl && (
            <img
              src={card.logoUrl}
              alt={card.company || "Logo"}
              className="mx-auto mb-4 h-8 max-w-[160px] object-contain"
            />
          )}
          {card.photoUrl ? (
            <img
              src={card.photoUrl}
              alt={card.name}
              className="mx-auto h-24 w-24 rounded-full border-4 border-white/80 object-cover shadow-md"
            />
          ) : (
            <div
              className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border-4 border-white/80 text-2xl font-bold shadow-md"
              style={{
                backgroundColor: headerTextLight ? "rgba(255,255,255,0.18)" : accent,
                color: "#ffffff",
              }}
            >
              {initialsOf(card.name)}
            </div>
          )}

          <h1 className={`mt-4 text-2xl font-bold ${headerTextLight ? "text-white" : "text-slate-900"}`}>
            {card.name}
          </h1>
          {(card.role || card.company) && (
            <p className={`mt-1 text-sm font-medium ${headerTextLight ? "text-white/90" : "text-slate-700"}`}>
              {[card.role, card.company].filter(Boolean).join(" · ")}
            </p>
          )}
          {card.location && (
            <p className={`mt-2 inline-flex items-center gap-1 text-xs ${headerTextLight ? "text-white/80" : "text-slate-500"}`}>
              <MapPin className="h-3.5 w-3.5" /> {card.location}
            </p>
          )}
        </div>

        {/* Body */}
        <div className="space-y-5 p-6">
          {card.bio && (
            <p className="text-center text-sm leading-relaxed text-slate-600">{card.bio}</p>
          )}

          {/* Primary actions */}
          <div className="grid grid-cols-2 gap-2.5">
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={handleDownloadVCard}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-white ${waHref ? "" : "col-span-2"}`}
              style={{ backgroundColor: accent }}
            >
              <Download className="h-4 w-4" /> Guardar contacto
            </button>
          </div>

          {/* Direct contact links */}
          <div className="grid grid-cols-1 gap-2">
            {card.phone && (
              <a
                href={`tel:${card.phone.replace(/\s+/g, "")}`}
                className="flex min-h-[44px] items-center gap-3 rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-800 hover:bg-slate-50"
              >
                <Phone className="h-4 w-4 shrink-0" style={{ color: accent }} />
                <span className="truncate">{card.phone}</span>
              </a>
            )}
            {card.email && (
              <a
                href={`mailto:${card.email}`}
                className="flex min-h-[44px] items-center gap-3 rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-800 hover:bg-slate-50"
              >
                <Mail className="h-4 w-4 shrink-0" style={{ color: accent }} />
                <span className="truncate">{card.email}</span>
              </a>
            )}
            {card.website && (
              <a
                href={card.website.startsWith("http") ? card.website : `https://${card.website}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center gap-3 rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-800 hover:bg-slate-50"
              >
                <Globe className="h-4 w-4 shrink-0" style={{ color: accent }} />
                <span className="truncate">{card.website.replace(/^https?:\/\//, "")}</span>
              </a>
            )}
            {card.mapsUrl && (
              <a
                href={card.mapsUrl.startsWith("http") ? card.mapsUrl : `https://${card.mapsUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center gap-3 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-900 hover:bg-slate-50"
              >
                <MapPin className="h-4 w-4 shrink-0" style={{ color: accent }} />
                <span>{card.location ? `Cómo llegar · ${card.location}` : "Ver ubicación en Google Maps"}</span>
              </a>
            )}
            {card.bookingUrl && (
              <a
                href={card.bookingUrl.startsWith("http") ? card.bookingUrl : `https://${card.bookingUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center gap-3 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-900 hover:bg-slate-50"
              >
                <Calendar className="h-4 w-4 shrink-0" style={{ color: accent }} />
                <span>Agendar reunión</span>
              </a>
            )}
          </div>

          {/* Detailed services (title + description + optional link) */}
          {card.serviceItems && card.serviceItems.filter((s) => s.title.trim()).length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Servicios
              </h2>
              <div className="space-y-2">
                {card.serviceItems
                  .filter((s) => s.title.trim())
                  .map((srv) => {
                    const inner = (
                      <>
                        <p className="text-sm font-semibold text-slate-900">{srv.title}</p>
                        {srv.description && (
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                            {srv.description}
                          </p>
                        )}
                      </>
                    );
                    return srv.url?.trim() ? (
                      <a
                        key={srv.id}
                        href={srv.url.startsWith("http") ? srv.url : `https://${srv.url}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition-colors hover:bg-slate-100"
                      >
                        {inner}
                      </a>
                    ) : (
                      <div key={srv.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                        {inner}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Services chips */}
          {card.services && card.services.filter(Boolean).length > 0 && (
            <div>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Servicios
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {card.services.filter(Boolean).map((srv, idx) => (
                  <span
                    key={idx}
                    className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-800"
                  >
                    {srv}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Custom Linktree-style bio links */}
          {Object.keys(groupedLinks).length > 0 && (
            <div className="space-y-3">
              {Object.entries(groupedLinks).map(([sectionName, sectionItems]) => (
                <div key={sectionName || "__default"} className="space-y-2">
                  {sectionName && (
                    <h2 className="text-center text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {sectionName}
                    </h2>
                  )}
                  {sectionItems.map((lnk) => {
                    const href = lnk.url.startsWith("http") ? lnk.url : `https://${lnk.url}`;
                    const isOutline = card.buttonStyle === "outline" && !lnk.highlighted;
                    const isGlass = card.buttonStyle === "glass" && !lnk.highlighted;
                    const isHard = card.buttonStyle === "hard-shadow";
                    return (
                      <a
                        key={lnk.id}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex min-h-[46px] w-full items-center justify-center px-4 py-2.5 text-center text-sm font-semibold transition-transform hover:scale-[1.01] ${shapeClass} ${
                          isHard
                            ? "border-2 border-slate-900 bg-amber-50/90 text-slate-900 shadow-[3px_3px_0px_#0f172a]"
                            : isOutline
                              ? "border-2 bg-transparent text-slate-900"
                              : isGlass
                                ? "border border-slate-300/70 bg-slate-100/80 text-slate-900 backdrop-blur-sm"
                                : "text-white shadow-sm"
                        }`}
                        style={
                          isHard
                            ? lnk.highlighted
                              ? { backgroundColor: accent, color: "#ffffff" }
                              : undefined
                            : isOutline
                              ? { borderColor: accent, color: accent }
                              : isGlass
                                ? undefined
                                : { backgroundColor: accent }
                        }
                      >
                        {lnk.highlighted ? `★ ${lnk.title}` : lnk.title}
                      </a>
                    );
                  })}
                </div>
              ))}
            </div>
          )}

          {/* Embedded YouTube presentation video */}
          {youtubeId && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-black aspect-video">
              <iframe
                src={`https://www.youtube.com/embed/${youtubeId}`}
                title="Video de presentación"
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          )}

          {/* Safe Calendar / Embed iframe */}
          {safeEmbedSrc && (
            <div className="space-y-2">
              {card.embedTitle && (
                <h2 className="text-center text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {card.embedTitle}
                </h2>
              )}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <iframe
                  src={safeEmbedSrc}
                  title={card.embedTitle || "Calendario / Embed"}
                  className="h-[460px] w-full border-0"
                  loading="lazy"
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                />
              </div>
            </div>
          )}

          {/* Social icons */}
          <SocialIconRow socialLinks={card.socialLinks} email={card.email} accent={accent} interactive />

          {/* Lead capture */}
          <div id="deja-tus-datos" className="scroll-mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            {submitted ? (
              <div className="flex flex-col items-center gap-2 py-2 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                <p className="text-sm font-semibold text-slate-900">Gracias por compartir tus datos</p>
                <p className="text-xs text-slate-600">
                  Nos pondremos en contacto contigo muy pronto.
                </p>
              </div>
            ) : !showForm ? (
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:border-slate-400"
              >
                <UserPlus className="h-4 w-4" style={{ color: accent }} />
                Dejar mis datos para que me contacten
              </button>
            ) : (
              <form onSubmit={handleSubmitLead} className="space-y-2.5">
                <h3 className="text-sm font-semibold text-slate-900">Deja tus datos</h3>
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Tu nombre *"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2"
                />
                <input
                  value={form.company}
                  onChange={(e) => setForm({ ...form, company: e.target.value })}
                  placeholder="Empresa o negocio"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2"
                />
                <PhoneCodeInput
                  value={form.phone}
                  onChange={(val) => setForm({ ...form, phone: val })}
                  placeholder="WhatsApp / teléfono"
                />
                <input
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="Correo electrónico"
                  type="email"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2"
                />
                <input
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  placeholder="Sitio web o red social (opcional)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2"
                />
                <input
                  value={form.interest}
                  onChange={(e) => setForm({ ...form, interest: e.target.value })}
                  placeholder="¿En qué te podemos ayudar?"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2"
                />
                <label className="flex items-start gap-2 text-[11px] leading-snug text-slate-600">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0"
                  />
                  <span>{card.consentText || DEFAULT_CONSENT_TEXT}</span>
                </label>
                {formError && (
                  <p className="rounded-md bg-red-50 px-2.5 py-1.5 text-xs text-red-700">{formError}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                    style={{ backgroundColor: accent }}
                  >
                    {submitting ? "Enviando..." : "Enviar datos"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-700"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Share & QR toggle */}
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Share2 className="h-3.5 w-3.5" /> {copied ? "Enlace copiado" : "Compartir"}
            </button>
            <button
              type="button"
              onClick={() => setShowQr((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {showQr ? "Ocultar QR" : "Mostrar mi QR"}
            </button>
          </div>

          {showQr && typeof window !== "undefined" && (
            <div className="flex justify-center pt-2">
              <QrCodeView value={window.location.href} fgColor={accent} logoUrl={card.logoUrl} size={160} />
            </div>
          )}
        </div>
      </div>

      {/* Feria-ready floating bottom action bar */}
      <div className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-24px)] max-w-md -translate-x-1/2">
        <div className="flex items-center justify-around rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xl backdrop-blur-md">
          <button
            type="button"
            onClick={() => setQrOverlayOpen(true)}
            className="flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold text-slate-800 active:bg-slate-100"
          >
            <QrCode className="h-5 w-5" style={{ color: accent }} />
            <span>QR</span>
          </button>
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold text-slate-800 active:bg-slate-100"
          >
            <ScanLine className="h-5 w-5" style={{ color: accent }} />
            <span>Escanear</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadVCard}
            className="flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold text-slate-800 active:bg-slate-100"
          >
            <Download className="h-5 w-5" style={{ color: accent }} />
            <span>Guardar</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold text-slate-800 active:bg-slate-100"
          >
            <Share2 className="h-5 w-5" style={{ color: accent }} />
            <span>{copied ? "Copiado" : "Compartir"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowForm(true);
              document.getElementById("deja-tus-datos")?.scrollIntoView({ behavior: "smooth" });
            }}
            className="flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-semibold text-white shadow-sm"
            style={{ backgroundColor: accent }}
          >
            <UserPlus className="h-5 w-5" />
            <span>Conectar</span>
          </button>
        </div>
      </div>

      {/* Full-screen dark QR overlay with Offline vCard switch */}
      {qrOverlayOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-between px-6 py-8 text-center text-white"
          style={{
            background: `linear-gradient(160deg, #0b0f19 0%, #111827 55%, ${accent} 145%)`,
          }}
        >
          <div className="flex w-full max-w-sm items-center justify-between">
            <span className="rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-medium backdrop-blur">
              {offlineQr ? "Guarda sin internet" : "Escanea para conectar"}
            </span>
            <button
              type="button"
              onClick={() => setQrOverlayOpen(false)}
              className="rounded-full bg-white/15 p-2 hover:bg-white/25"
              aria-label="Cerrar QR"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="my-4 rounded-3xl border-4 bg-white p-3.5 shadow-2xl" style={{ borderColor: accent }}>
            <QrCodeView
              value={offlineQr ? buildVCard(card) : typeof window !== "undefined" ? window.location.href : ""}
              label={card.name}
              fgColor="#0f172a"
              bgColor="#ffffff"
              logoUrl={offlineQr ? undefined : card.logoUrl}
              size={240}
            />
          </div>

          <div className="w-full max-w-sm space-y-4">
            <div>
              <h3 className="text-2xl font-bold">{card.name}</h3>
              {(card.role || card.company) && (
                <p className="mt-0.5 text-xs text-white/80">
                  {[card.role, card.company].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur">
              <div className="flex items-center gap-2 text-left">
                {offlineQr ? (
                  <WifiOff className="h-4 w-4 text-amber-300 shrink-0" />
                ) : (
                  <Wifi className="h-4 w-4 text-emerald-300 shrink-0" />
                )}
                <div>
                  <p className="text-xs font-semibold">Modo sin conexión</p>
                  <p className="text-[11px] text-white/75">
                    {offlineQr ? "vCard directa dentro del QR" : "Abre tu tarjeta web completa"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={offlineQr}
                onClick={() => setOfflineQr((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                  offlineQr ? "bg-amber-400" : "bg-white/25"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    offlineQr ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            {/* Quick floating flip + scan bar on QR back face */}
            <div className="flex items-center justify-around rounded-2xl border border-white/15 bg-white/10 p-1.5 backdrop-blur">
              <button
                type="button"
                onClick={() => setQrOverlayOpen(false)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2.5 text-xs font-bold text-slate-900"
              >
                <QrCode className="h-4 w-4" />
                Ver tarjeta
              </button>
              <button
                type="button"
                onClick={() => {
                  setQrOverlayOpen(false);
                  setScannerOpen(true);
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
              >
                <ScanLine className="h-4 w-4" />
                Escanear
              </button>
            </div>
          </div>
        </div>
      )}

      <UnifiedScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
}
