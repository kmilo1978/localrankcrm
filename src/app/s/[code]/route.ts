import { NextRequest, NextResponse } from "next/server";
import { getDefaultSyncRow, saveSyncPayload, wsKey } from "@/lib/networking-server";

export const dynamic = "force-dynamic";

type ShortUrlEntry = {
  id: string;
  originalUrl: string;
  shortCode: string;
  label?: string;
  clicks?: number;
  createdAt?: string;
};

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const cleanCode = code.trim();
  if (!cleanCode) {
    return NextResponse.redirect(new URL("/preview/url-shortener", req.url));
  }

  try {
    const sync = await getDefaultSyncRow();
    if (!sync) {
      return NextResponse.redirect(new URL("/preview/url-shortener", req.url));
    }

    const storageKey = wsKey("short_urls");
    const rawList = sync.payload[storageKey] ?? sync.payload.short_urls;
    const list: ShortUrlEntry[] =
      typeof rawList === "string"
        ? (JSON.parse(rawList) as ShortUrlEntry[])
        : Array.isArray(rawList)
          ? (rawList as ShortUrlEntry[])
          : [];

    const matchIndex = list.findIndex((u) => u.shortCode === cleanCode);
    if (matchIndex === -1) {
      return NextResponse.redirect(new URL("/preview/url-shortener", req.url));
    }

    const match = list[matchIndex]!;
    const updatedList = list.map((item, idx) =>
      idx === matchIndex ? { ...item, clicks: (item.clicks || 0) + 1 } : item
    );

    const nextPayload: Record<string, unknown> = {
      ...sync.payload,
      [storageKey]: JSON.stringify(updatedList),
    };
    await saveSyncPayload(sync.orgId, nextPayload, "url-shortener");

    const target = match.originalUrl?.trim() || "";
    const parsed = new URL(target.startsWith("http") ? target : `https://${target}`);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return NextResponse.redirect(parsed, { status: 302 });
    }
  } catch {
    // Safe fallback below
  }

  return NextResponse.redirect(new URL("/preview/url-shortener", req.url));
}
