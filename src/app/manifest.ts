import type { MetadataRoute } from "next";
import { DEFAULT_BRANDING } from "@/lib/branding";
import { getBranding } from "@/server/branding";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const branding = await getBranding().catch(() => DEFAULT_BRANDING);
  const themeColor = branding.accent || "#00288e";

  return {
    name: `${branding.name} CRM`,
    short_name: branding.name,
    description:
      "Plataforma CRM de ventas, prospección, bandeja omnicanal, soporte y automatización con IA.",
    // Use the regular app entry point so installed PWAs follow the same auth
    // and redirect flow as the browser instead of always opening demo mode.
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#ffffff",
    theme_color: themeColor,
    lang: "es",
    categories: ["business", "productivity"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Bandeja Unificada",
        short_name: "Bandeja",
        url: "/inbox",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Contactos",
        short_name: "Contactos",
        url: "/contacts",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Pipeline",
        short_name: "Pipeline",
        url: "/pipeline",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
