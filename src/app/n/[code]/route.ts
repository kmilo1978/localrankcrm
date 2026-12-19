import { NextRequest, NextResponse } from "next/server";
import { appendUtmParams } from "@/lib/networking-store";
import { resolveNfcCardAndRecordTap } from "@/lib/networking-server";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const nfc = await resolveNfcCardAndRecordTap(code);

  if (!nfc || !nfc.destinationUrl) {
    return NextResponse.redirect(new URL("/preview/networking", req.url));
  }

  const baseTarget = appendUtmParams(nfc.destinationUrl, {
    source: "nfc",
    medium: "tarjeta_fisica",
    campaign: nfc.code,
  });

  if (baseTarget.startsWith("/")) {
    const url = new URL(baseTarget, req.url);
    url.searchParams.set("src", "nfc");
    url.searchParams.set("nfc", nfc.code);
    return NextResponse.redirect(url, { status: 302 });
  }

  try {
    const external = new URL(baseTarget);
    if (external.protocol === "https:" || external.protocol === "http:") {
      return NextResponse.redirect(external, { status: 302 });
    }
  } catch {
    // Fallback below
  }

  return NextResponse.redirect(new URL("/preview/networking", req.url));
}
