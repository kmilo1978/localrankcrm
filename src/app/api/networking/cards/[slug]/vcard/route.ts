import { NextResponse } from "next/server";
import { getPublicCardBySlug, incrementCardVcardDownload } from "@/lib/networking-server";
import { buildVCard, slugify } from "@/lib/networking-store";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const card = await getPublicCardBySlug(slug, false);

  if (!card) {
    return new NextResponse("Tarjeta no encontrada", { status: 404 });
  }

  await incrementCardVcardDownload(slug);
  const vcf = buildVCard(card);
  const fileName = `${slugify(card.name || card.slug) || "contacto"}.vcf`;

  return new NextResponse(vcf, {
    status: 200,
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
