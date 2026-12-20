import { NextRequest, NextResponse } from "next/server";
import { getPublicCardBySlug } from "@/lib/networking-server";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const track = req.nextUrl.searchParams.get("track") === "1";
  const card = await getPublicCardBySlug(slug, track);

  if (!card) {
    return NextResponse.json(
      { ok: false, error: "Tarjeta no encontrada o desactivada." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: true,
    card: {
      id: card.id,
      slug: card.slug,
      template: card.template,
      primaryColor: card.primaryColor,
      name: card.name,
      role: card.role,
      company: card.company,
      bio: card.bio,
      photoUrl: card.photoUrl,
      logoUrl: card.logoUrl,
      phone: card.phone,
      whatsapp: card.whatsapp,
      email: card.email,
      website: card.website,
      location: card.location,
      bookingUrl: card.bookingUrl,
      services: card.services,
      serviceItems: card.serviceItems,
      socialLinks: card.socialLinks,
      consentText: card.consentText,
      buttonStyle: card.buttonStyle,
      buttonShape: card.buttonShape,
      fontStyle: card.fontStyle,
      backgroundUrl: card.backgroundUrl,
      bannerUrl: card.bannerUrl,
      youtubeUrl: card.youtubeUrl,
      mapsUrl: card.mapsUrl,
      embedTitle: card.embedTitle,
      embedUrl: card.embedUrl,
      customLinks: card.customLinks,
    },
  });
}
