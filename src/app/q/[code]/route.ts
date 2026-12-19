import { NextRequest, NextResponse } from "next/server";
import { appendUtmParams } from "@/lib/networking-store";
import { resolveDynamicQrAndRecordScan } from "@/lib/networking-server";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const qr = await resolveDynamicQrAndRecordScan(code);

  if (!qr || !qr.destinationUrl) {
    return NextResponse.redirect(new URL("/preview/networking", req.url));
  }

  const withUtm = appendUtmParams(qr.destinationUrl, {
    source: qr.utmSource || "qr",
    medium: qr.utmMedium || "networking",
    campaign: qr.utmCampaign,
    qrCode: qr.code,
  });

  if (withUtm.startsWith("/")) {
    return NextResponse.redirect(new URL(withUtm, req.url), { status: 302 });
  }

  try {
    const external = new URL(withUtm);
    if (external.protocol === "https:" || external.protocol === "http:") {
      return NextResponse.redirect(external, { status: 302 });
    }
  } catch {
    // Fallback below
  }

  return NextResponse.redirect(new URL("/preview/networking", req.url));
}
