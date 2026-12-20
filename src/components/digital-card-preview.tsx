"use client";

import { useState } from "react";
import {
  Calendar,
  Download,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { buildVCard, normalizePhoneDigits, type DigitalCard } from "@/lib/networking-store";
import { SocialIconRow } from "@/components/social-icon-row";
import { QrCodeView } from "@/components/qr-code-view";

function initialsOf(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "LR"
  );
}

export function DigitalCardPreviewModal({
  card,
  onClose,
}: {
  card: DigitalCard;
  onClose: () => void;
}) {
  const [showQrBack, setShowQrBack] = useState(false);
  const [offlineQr, setOfflineQr] = useState(false);

  const accent = card.primaryColor || "#00288e";
  const isDark = card.template === "oscuro";
  const isGradient = card.template === "gradiente";
  const isBrand = card.template === "marca";

  const headerStyle = isGradient
    ? { background: `linear-gradient(135deg, ${accent} 0%, #0f172a 100%)` }
    : isBrand
      ? { backgroundColor: accent }
      : isDark
        ? { backgroundColor: "#0f172a" }
        : { backgroundColor: "#ffffff" };

  const headerTextLight = isGradient || isBrand || isDark || Boolean(card.bannerUrl);
  const waDigits = normalizePhoneDigits(card.whatsapp || card.phone);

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
    const match = raw.match(
      /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
    );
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

  const publicUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/c/${card.slug}`
      : `https://localrankcrm-livid.vercel.app/c/${card.slug}`;

  const qrValue = offlineQr ? buildVCard(card) : publicUrl;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-[390px] flex-col overflow-hidden rounded-[2.2rem] border-8 border-slate-900 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar with Flip toggle */}
        <div className="flex items-center justify-between gap-2 bg-slate-900 px-4 py-2 text-white">
          <span className="truncate text-[11px] font-medium text-white/80">
            {showQrBack ? "Reverso · Escanea para conectar" : `Frente · /c/${card.slug}`}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowQrBack((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-white/25"
            >
              <RotateCcw className="h-3 w-3" />
              {showQrBack ? "Ver tarjeta" : "Voltear a QR"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-white/15 p-1 hover:bg-white/25"
              aria-label="Cerrar vista previa"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Back side: Big dark QR + Offline Mode switch */}
        {showQrBack ? (
          <div
            className="flex flex-1 flex-col items-center justify-between px-6 py-8 text-center text-white"
            style={{
              background: `linear-gradient(160deg, #0b0f19 0%, #111827 55%, ${accent} 145%)`,
            }}
          >
            <div className="rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-medium backdrop-blur">
              {offlineQr ? "Escanea y guarda sin internet" : "Escanea para conectar"}
            </div>

            <div className="my-4 rounded-3xl border-4 bg-white p-3 shadow-2xl" style={{ borderColor: accent }}>
              <QrCodeView
                value={qrValue}
                label={card.name}
                fgColor="#0f172a"
                bgColor="#ffffff"
                logoUrl={offlineQr ? undefined : card.logoUrl}
                size={210}
              />
            </div>

            <div className="space-y-4 w-full">
              <div>
                <h3 className="text-xl font-bold">{card.name || "Tu nombre"}</h3>
                {(card.role || card.company) && (
                  <p className="mt-0.5 text-xs text-white/80">
                    {[card.role, card.company].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>

              {/* Offline Mode toggle */}
              <div className="flex items-center justify-between rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur">
                <div className="flex items-center gap-2 text-left">
                  {offlineQr ? (
                    <WifiOff className="h-4 w-4 text-amber-300 shrink-0" />
                  ) : (
                    <Wifi className="h-4 w-4 text-emerald-300 shrink-0" />
                  )}
                  <div>
                    <p className="text-xs font-semibold">Modo sin conexión</p>
                    <p className="text-[10px] text-white/70">
                      {offlineQr
                        ? "QR guarda tu vCard directo sin señal"
                        : "QR abre tu tarjeta web completa"}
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
            </div>
          </div>
        ) : (
          /* Front side: Digital Card */
          <div
            className={`flex-1 overflow-y-auto px-3 py-4 ${fontClass} ${isDark ? "bg-slate-950" : "bg-slate-100"}`}
            style={wrapperStyle}
          >
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg">
              {/* Hero */}
              <div
                className="px-5 pb-5 pt-7 text-center"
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
                    className="mx-auto mb-3 h-7 max-w-[140px] object-contain"
                  />
                )}
                {card.photoUrl ? (
                  <img
                    src={card.photoUrl}
                    alt={card.name}
                    className="mx-auto h-20 w-20 rounded-full border-4 border-white/80 object-cover shadow"
                  />
                ) : (
                  <div
                    className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border-4 border-white/80 text-xl font-bold shadow"
                    style={{
                      backgroundColor: headerTextLight ? "rgba(255,255,255,0.2)" : accent,
                      color: "#ffffff",
                    }}
                  >
                    {initialsOf(card.name)}
                  </div>
                )}

                <h3 className={`mt-3 text-xl font-bold ${headerTextLight ? "text-white" : "text-slate-900"}`}>
                  {card.name || "Tu nombre"}
                </h3>
                {(card.role || card.company) && (
                  <p className={`mt-0.5 text-xs font-medium ${headerTextLight ? "text-white/90" : "text-slate-700"}`}>
                    {[card.role, card.company].filter(Boolean).join(" · ")}
                  </p>
                )}
                {card.location && (
                  <p className={`mt-1.5 inline-flex items-center gap-1 text-[11px] ${headerTextLight ? "text-white/85" : "text-slate-500"}`}>
                    <MapPin className="h-3 w-3" /> {card.location}
                  </p>
                )}
              </div>

              {/* Body */}
              <div className="space-y-4 p-4">
                {card.bio && (
                  <p className="text-center text-xs leading-relaxed text-slate-600">{card.bio}</p>
                )}

                {/* Primary buttons + Flip to QR */}
                <div className="grid grid-cols-2 gap-2">
                  {waDigits && (
                    <div className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white">
                      <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                    </div>
                  )}
                  <div
                    className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-white ${waDigits ? "" : "col-span-2"}`}
                    style={{ backgroundColor: accent }}
                  >
                    <Download className="h-3.5 w-3.5" /> Guardar
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowQrBack(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" style={{ color: accent }} />
                  Voltear para mostrar QR grande (Online / Sin conexión)
                </button>

                {/* Direct links */}
                <div className="space-y-1.5 text-xs">
                  {card.phone && (
                    <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-slate-800">
                      <Phone className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
                      <span className="truncate">{card.phone}</span>
                    </div>
                  )}
                  {card.email && (
                    <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-slate-800">
                      <Mail className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
                      <span className="truncate">{card.email}</span>
                    </div>
                  )}
                  {card.website && (
                    <div className="flex items-center gap-2 rounded-lg border px-3 py-2 text-slate-800">
                      <Globe className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
                      <span className="truncate">{card.website.replace(/^https?:\/\//, "")}</span>
                    </div>
                  )}
                  {card.mapsUrl && (
                    <div className="flex items-center gap-2 rounded-lg border px-3 py-2 font-medium text-slate-900">
                      <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
                      <span className="truncate">{card.location ? `Cómo llegar · ${card.location}` : "Ver ubicación en Google Maps"}</span>
                    </div>
                  )}
                  {card.bookingUrl && (
                    <div className="flex items-center gap-2 rounded-lg border px-3 py-2 font-medium text-slate-900">
                      <Calendar className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
                      <span>Agendar reunión</span>
                    </div>
                  )}
                </div>

                {/* Linktree custom links */}
                {Object.keys(groupedLinks).length > 0 && (
                  <div className="space-y-2.5">
                    {Object.entries(groupedLinks).map(([sec, list]) => (
                      <div key={sec || "__default"} className="space-y-1.5">
                        {sec && (
                          <p className="text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                            {sec}
                          </p>
                        )}
                        {list.map((lnk) => {
                          const isOutline = card.buttonStyle === "outline" && !lnk.highlighted;
                          const isGlass = card.buttonStyle === "glass" && !lnk.highlighted;
                          const isHard = card.buttonStyle === "hard-shadow";
                          return (
                            <div
                              key={lnk.id}
                              className={`flex items-center justify-center px-3 py-2.5 text-center text-xs font-semibold ${shapeClass} ${
                                isHard
                                  ? "border-2 border-slate-900 bg-amber-50/90 text-slate-900 shadow-[3px_3px_0px_#0f172a]"
                                  : isOutline
                                    ? "border-2 bg-transparent"
                                    : isGlass
                                      ? "border border-slate-300/70 bg-slate-100/80 text-slate-900"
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
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}

                {/* Video */}
                {youtubeId && (
                  <div className="aspect-video overflow-hidden rounded-xl border bg-black">
                    <iframe
                      src={`https://www.youtube.com/embed/${youtubeId}`}
                      title="Video"
                      className="h-full w-full"
                      allowFullScreen
                    />
                  </div>
                )}

                {/* Calendar / Embed */}
                {safeEmbedSrc && (
                  <div className="space-y-1.5">
                    {card.embedTitle && (
                      <p className="text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        {card.embedTitle}
                      </p>
                    )}
                    <div className="overflow-hidden rounded-xl border bg-white">
                      <iframe
                        src={safeEmbedSrc}
                        title={card.embedTitle || "Calendario / Embed"}
                        className="h-72 w-full border-0"
                        loading="lazy"
                        sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                      />
                    </div>
                  </div>
                )}

                {/* Detailed services */}
                {card.serviceItems && card.serviceItems.filter((s) => s.title.trim()).length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      Servicios
                    </p>
                    {card.serviceItems
                      .filter((s) => s.title.trim())
                      .map((srv) => (
                        <div key={srv.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-left">
                          <p className="text-xs font-semibold text-slate-900">{srv.title}</p>
                          {srv.description && (
                            <p className="mt-0.5 text-[11px] leading-snug text-slate-600">{srv.description}</p>
                          )}
                        </div>
                      ))}
                  </div>
                )}

                {/* Services chips */}
                {card.services && card.services.filter(Boolean).length > 0 && (
                  <div className="flex flex-wrap justify-center gap-1">
                    {card.services.filter(Boolean).map((srv, idx) => (
                      <span key={idx} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-medium text-slate-800">
                        {srv}
                      </span>
                    ))}
                  </div>
                )}

                {/* Social icons */}
                <SocialIconRow socialLinks={card.socialLinks} email={card.email} accent={accent} interactive={false} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
