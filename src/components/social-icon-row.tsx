"use client";

import type { SocialLinks } from "@/lib/networking-store";
import { Mail } from "lucide-react";

type IconKey = "instagram" | "linkedin" | "facebook" | "tiktok" | "x" | "youtube";

function SocialSvg({ type }: { type: IconKey }) {
  switch (type) {
    case "instagram":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
        </svg>
      );
    case "linkedin":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
          <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
          <rect x="2" y="9" width="4" height="12" />
          <circle cx="4" cy="4" r="2" />
        </svg>
      );
    case "facebook":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
          <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
        </svg>
      );
    case "tiktok":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
        </svg>
      );
    case "x":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case "youtube":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
  }
}

export function SocialIconRow({
  socialLinks,
  email,
  accent,
  interactive = true,
}: {
  socialLinks?: SocialLinks;
  email?: string;
  accent?: string;
  interactive?: boolean;
}) {
  const allItems: Array<{ key: IconKey; label: string; url?: string }> = [
    { key: "instagram", label: "Instagram", url: socialLinks?.instagram },
    { key: "tiktok", label: "TikTok", url: socialLinks?.tiktok },
    { key: "linkedin", label: "LinkedIn", url: socialLinks?.linkedin },
    { key: "facebook", label: "Facebook", url: socialLinks?.facebook },
    { key: "x", label: "X", url: socialLinks?.x },
    { key: "youtube", label: "YouTube", url: socialLinks?.youtube },
  ];
  const items = allItems.filter((s) => s.url && s.url.trim().length > 0);

  if (items.length === 0 && !email?.trim()) return null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
      {items.map((s) => {
        const href = s.url!.startsWith("http") ? s.url! : `https://${s.url!}`;
        const className =
          "flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-800 shadow-sm transition-transform hover:scale-110";
        return interactive ? (
          <a
            key={s.key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={s.label}
            title={s.label}
            className={className}
            style={accent ? { color: accent } : undefined}
          >
            <SocialSvg type={s.key} />
          </a>
        ) : (
          <span
            key={s.key}
            aria-label={s.label}
            title={s.label}
            className={className}
            style={accent ? { color: accent } : undefined}
          >
            <SocialSvg type={s.key} />
          </span>
        );
      })}
      {email?.trim() && (
        interactive ? (
          <a
            href={`mailto:${email.trim()}`}
            aria-label="Correo"
            title="Correo"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-800 shadow-sm transition-transform hover:scale-110"
            style={accent ? { color: accent } : undefined}
          >
            <Mail className="h-5 w-5" />
          </a>
        ) : (
          <span
            aria-label="Correo"
            title="Correo"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-800 shadow-sm"
            style={accent ? { color: accent } : undefined}
          >
            <Mail className="h-5 w-5" />
          </span>
        )
      )}
    </div>
  );
}
