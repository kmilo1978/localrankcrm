"use client";

import { useState } from "react";
import { Check, Copy, Mail, MessageCircle, MessageSquare, Share2, X } from "lucide-react";
import { QrCodeView } from "@/components/qr-code-view";
import type { DigitalCard } from "@/lib/networking-store";

export function ShareCardModal({
  card,
  publicUrl,
  onClose,
}: {
  card: DigitalCard;
  publicUrl: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(publicUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleNativeShare() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: card.name,
          text: `${card.name}${card.company ? ` · ${card.company}` : ""}`,
          url: publicUrl,
        });
        return;
      } catch {
        // cancelled
      }
    }
    await handleCopy();
  }

  const shareText = encodeURIComponent(`Hola, te comparto mi tarjeta digital de ${card.name}: ${publicUrl}`);

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top row: avatar + name + QR */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center gap-2.5">
              {card.photoUrl ? (
                <img
                  src={card.photoUrl}
                  alt={card.name}
                  className="h-12 w-12 rounded-full object-cover border"
                />
              ) : (
                <div
                  className="flex h-12 w-12 items-center justify-center rounded-full text-sm font-bold text-white"
                  style={{ backgroundColor: card.primaryColor || "#00288e" }}
                >
                  {(card.name || "LR").slice(0, 2).toUpperCase()}
                </div>
              )}
              <button
                type="button"
                onClick={onClose}
                className="ml-auto rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200 sm:hidden"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <h3 className="text-lg font-bold leading-tight text-slate-900">{card.name}</h3>
              <p className="text-xs text-slate-500">
                {[card.role, card.company].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>

          <div className="shrink-0 rounded-2xl border bg-white p-2 shadow-sm text-center">
            <QrCodeView
              value={publicUrl}
              label={card.name}
              fgColor={card.primaryColor || "#00288e"}
              logoUrl={card.logoUrl}
              size={84}
            />
            <span className="mt-1 block text-[10px] text-slate-500">Escanea aquí</span>
          </div>
        </div>

        {/* Copy URL pill */}
        <div className="flex items-center gap-2 rounded-full border bg-slate-50 px-3 py-2">
          <span className="min-w-0 flex-1 truncate text-xs text-slate-700">{publicUrl}</span>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex shrink-0 items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copiado" : "Copiar"}
          </button>
        </div>

        {/* Quick share list */}
        <div className="space-y-1">
          <a
            href={`https://wa.me/?text=${shareText}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <MessageCircle className="h-4 w-4" />
            </span>
            WhatsApp
          </a>
          <a
            href={`mailto:?subject=${encodeURIComponent(`Tarjeta digital de ${card.name}`)}&body=${shareText}`}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700">
              <Mail className="h-4 w-4" />
            </span>
            Correo
          </a>
          <a
            href={`sms:?&body=${shareText}`}
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700">
              <MessageSquare className="h-4 w-4" />
            </span>
            Mensaje (SMS)
          </a>
          <a
            href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(publicUrl)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-blue-700 font-bold text-xs">
              in
            </span>
            Publicar en LinkedIn
          </a>
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700">
              <Share2 className="h-4 w-4" />
            </span>
            Más opciones...
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-xl border py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}
