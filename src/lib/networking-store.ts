import { generateId, loadFromStorage, saveToStorage } from "@/lib/local-storage";

export type CardTemplate = "claro" | "oscuro" | "marca" | "gradiente";
export type CardButtonStyle = "solid" | "outline" | "glass" | "hard-shadow";
export type CardButtonShape = "square" | "rounded" | "pill";
export type CardFontStyle = "modern" | "classic" | "mono";

export type CustomBioLink = {
  id: string;
  title: string;
  url: string;
  section?: string;
  highlighted?: boolean;
};

export type CardServiceItem = {
  id: string;
  title: string;
  description?: string;
  url?: string;
};

export type SocialLinks = {
  instagram?: string;
  linkedin?: string;
  facebook?: string;
  tiktok?: string;
  x?: string;
  youtube?: string;
};

export type DigitalCard = {
  id: string;
  slug: string;
  active: boolean;
  template: CardTemplate;
  primaryColor: string;
  buttonStyle?: CardButtonStyle;
  buttonShape?: CardButtonShape;
  fontStyle?: CardFontStyle;
  backgroundUrl?: string;
  bannerUrl?: string;
  youtubeUrl?: string;
  mapsUrl?: string;
  embedTitle?: string;
  embedUrl?: string;
  customLinks?: CustomBioLink[];
  name: string;
  role: string;
  company: string;
  bio: string;
  photoUrl?: string;
  logoUrl?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  website?: string;
  location?: string;
  bookingUrl?: string;
  services: string[];
  serviceItems?: CardServiceItem[];
  tags?: string[];
  socialLinks: SocialLinks;
  consentText: string;
  views: number;
  vcardDownloads: number;
  leadsCaptured: number;
  createdAt: string;
  updatedAt: string;
};

export type QrTargetType = "card" | "url" | "whatsapp" | "event";

export type DynamicQrCode = {
  id: string;
  code: string;
  label: string;
  type: QrTargetType;
  targetId?: string;
  destinationUrl: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  fgColor: string;
  bgColor: string;
  logoUrl?: string;
  scans: number;
  conversions: number;
  active: boolean;
  createdAt: string;
};

export type QrScanEvent = {
  id: string;
  qrCode: string;
  source: "qr" | "nfc" | "direct";
  scannedAt: string;
};

export type NfcCard = {
  id: string;
  code: string;
  label: string;
  cardSlug: string;
  destinationUrl: string;
  active: boolean;
  taps: number;
  conversions: number;
  notes?: string;
  createdAt: string;
};

export type EventStatus = "planificado" | "activo" | "finalizado";

export type NetworkingEvent = {
  id: string;
  name: string;
  date: string;
  location?: string;
  campaign: string;
  budget: number;
  revenue: number;
  salesCount: number;
  status: EventStatus;
  notes?: string;
  createdAt: string;
};

export type NetworkingCapture = {
  id: string;
  cardSlug: string;
  qrCode?: string;
  nfcCode?: string;
  eventId?: string;
  source: "qr" | "nfc" | "direct";
  name: string;
  company?: string;
  phone?: string;
  email?: string;
  website?: string;
  interest?: string;
  notes?: string;
  consentGiven: boolean;
  consentAt: string;
  contactId?: string;
  pipelineLeadId?: string;
  isDuplicate?: boolean;
  createdAt: string;
};

export const DIGITAL_CARDS_KEY = "digital_cards";
export const DYNAMIC_QRS_KEY = "dynamic_qr_codes";
export const NFC_CARDS_KEY = "nfc_cards";
export const NETWORKING_EVENTS_KEY = "networking_events";
export const NETWORKING_CAPTURES_KEY = "networking_captures";
export const QR_SCAN_EVENTS_KEY = "qr_scan_events";

export const DEFAULT_CONSENT_TEXT =
  "Autorizo el tratamiento de mis datos personales para ser contactado comercialmente conforme a la Ley 1581 de 2012.";

export const TEMPLATE_LABELS: Record<CardTemplate, string> = {
  claro: "Claro limpio",
  oscuro: "Oscuro ejecutivo",
  marca: "Color de marca",
  gradiente: "Gradiente moderno",
};

export const DEFAULT_DIGITAL_CARDS: DigitalCard[] = [
  {
    id: "card_default_1",
    slug: "localrank",
    active: true,
    template: "marca",
    primaryColor: "#00288e",
    name: "Tu Nombre",
    role: "Director Comercial",
    company: "LocalRank",
    bio: "Ayudamos a negocios locales a atraer clientes reales con posicionamiento, automatización y CRM inteligente.",
    phone: "+57 300 000 0000",
    whatsapp: "573000000000",
    email: "contacto@localrank.com.co",
    website: "https://localrank.com.co",
    location: "Medellín, Colombia",
    bookingUrl: "",
    services: ["SEO Local y Google Maps", "Automatización con IA", "CRM y WhatsApp"],
    socialLinks: {
      instagram: "",
      linkedin: "",
    },
    consentText: DEFAULT_CONSENT_TEXT,
    views: 0,
    vcardDownloads: 0,
    leadsCaptured: 0,
    createdAt: new Date().toISOString().split("T")[0]!,
    updatedAt: new Date().toISOString(),
  },
];

export const DEFAULT_DYNAMIC_QRS: DynamicQrCode[] = [
  {
    id: "qr_default_1",
    code: "tarjeta-principal",
    label: "QR Tarjeta Principal",
    type: "card",
    targetId: "localrank",
    destinationUrl: "/c/localrank?src=qr&qr=tarjeta-principal",
    utmSource: "qr",
    utmMedium: "networking",
    utmCampaign: "tarjeta_principal",
    fgColor: "#00288e",
    bgColor: "#ffffff",
    scans: 0,
    conversions: 0,
    active: true,
    createdAt: new Date().toISOString().split("T")[0]!,
  },
];

export const QR_PRESET_FG_COLORS = [
  "#00288e",
  "#0f172a",
  "#059669",
  "#dc2626",
  "#7c3aed",
  "#ea580c",
  "#db2777",
  "#0284c7",
];

export const QR_PRESET_BG_COLORS = [
  "#ffffff",
  "#f8fafc",
  "#eff6ff",
  "#ecfdf5",
  "#fefce8",
  "#fdf2f8",
];

export async function compressImageFile(
  file: File,
  maxWidth: number,
  maxHeight: number,
  preserveTransparency = false
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Archivo de imagen no válido."));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const mime = preserveTransparency ? "image/png" : "image/jpeg";
        const dataUrl = preserveTransparency
          ? canvas.toDataURL(mime)
          : canvas.toDataURL(mime, 0.85);
        resolve(dataUrl);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function normalizePhoneDigits(phone?: string): string {
  if (!phone) return "";
  return phone.replace(/\D/g, "");
}

export function buildCardUrl(slug: string, origin?: string, extra?: Record<string, string>): string {
  const base = origin || (typeof window !== "undefined" ? window.location.origin : "");
  const params = new URLSearchParams(extra || {});
  const qs = params.toString();
  return `${base}/c/${encodeURIComponent(slug)}${qs ? `?${qs}` : ""}`;
}

export function buildQrRedirectUrl(code: string, origin?: string): string {
  const base = origin || (typeof window !== "undefined" ? window.location.origin : "");
  return `${base}/q/${encodeURIComponent(code)}`;
}

export function buildNfcRedirectUrl(code: string, origin?: string): string {
  const base = origin || (typeof window !== "undefined" ? window.location.origin : "");
  return `${base}/n/${encodeURIComponent(code)}`;
}

export function appendUtmParams(
  rawUrl: string,
  utm?: { source?: string; medium?: string; campaign?: string; qrCode?: string }
): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "/";
  const isRelative = trimmed.startsWith("/");
  try {
    const url = isRelative ? new URL(trimmed, "https://local.invalid") : new URL(trimmed);
    if (utm?.source && !url.searchParams.has("utm_source")) url.searchParams.set("utm_source", utm.source);
    if (utm?.medium && !url.searchParams.has("utm_medium")) url.searchParams.set("utm_medium", utm.medium);
    if (utm?.campaign && !url.searchParams.has("utm_campaign")) url.searchParams.set("utm_campaign", utm.campaign);
    if (utm?.qrCode && !url.searchParams.has("qr")) url.searchParams.set("qr", utm.qrCode);
    return isRelative ? `${url.pathname}${url.search}${url.hash}` : url.toString();
  } catch {
    return trimmed;
  }
}

function escapeVCard(value?: string): string {
  if (!value) return "";
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");
}

export function buildVCard(card: DigitalCard): string {
  const lines: string[] = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `FN:${escapeVCard(card.name)}`,
    `N:${escapeVCard(card.name)};;;;`,
  ];
  if (card.company) lines.push(`ORG:${escapeVCard(card.company)}`);
  if (card.role) lines.push(`TITLE:${escapeVCard(card.role)}`);
  if (card.phone) lines.push(`TEL;TYPE=CELL,VOICE:${card.phone.trim()}`);
  if (card.whatsapp && card.whatsapp.replace(/\D/g, "") !== (card.phone || "").replace(/\D/g, "")) {
    lines.push(`TEL;TYPE=MSG:${card.whatsapp.trim()}`);
  }
  if (card.email) lines.push(`EMAIL;TYPE=INTERNET:${card.email.trim()}`);
  if (card.website) lines.push(`URL:${card.website.trim()}`);
  if (card.location) lines.push(`ADR;TYPE=WORK:;;${escapeVCard(card.location)};;;;`);
  if (card.bio) lines.push(`NOTE:${escapeVCard(card.bio)}`);
  lines.push("END:VCARD");
  return lines.join("\r\n");
}

export function loadDigitalCards(): DigitalCard[] {
  const stored = loadFromStorage<DigitalCard[] | null>(DIGITAL_CARDS_KEY, null);
  if (!stored || !Array.isArray(stored) || stored.length === 0) {
    return DEFAULT_DIGITAL_CARDS;
  }
  return stored;
}

export function saveDigitalCards(cards: DigitalCard[]): void {
  saveToStorage(DIGITAL_CARDS_KEY, cards);
}

export function loadDynamicQrs(): DynamicQrCode[] {
  const stored = loadFromStorage<DynamicQrCode[] | null>(DYNAMIC_QRS_KEY, null);
  if (!stored || !Array.isArray(stored)) {
    return DEFAULT_DYNAMIC_QRS;
  }
  return stored;
}

export function saveDynamicQrs(qrs: DynamicQrCode[]): void {
  saveToStorage(DYNAMIC_QRS_KEY, qrs);
}

export function loadNfcCards(): NfcCard[] {
  const stored = loadFromStorage<NfcCard[] | null>(NFC_CARDS_KEY, null);
  return Array.isArray(stored) ? stored : [];
}

export function saveNfcCards(cards: NfcCard[]): void {
  saveToStorage(NFC_CARDS_KEY, cards);
}

export function loadNetworkingEvents(): NetworkingEvent[] {
  const stored = loadFromStorage<NetworkingEvent[] | null>(NETWORKING_EVENTS_KEY, null);
  return Array.isArray(stored) ? stored : [];
}

export function saveNetworkingEvents(events: NetworkingEvent[]): void {
  saveToStorage(NETWORKING_EVENTS_KEY, events);
}

export function loadNetworkingCaptures(): NetworkingCapture[] {
  const stored = loadFromStorage<NetworkingCapture[] | null>(NETWORKING_CAPTURES_KEY, null);
  return Array.isArray(stored) ? stored : [];
}

export function saveNetworkingCaptures(captures: NetworkingCapture[]): void {
  saveToStorage(NETWORKING_CAPTURES_KEY, captures);
}

/** Local CRM lead capture helper (used when testing locally without Supabase write). */
export function captureLeadLocally(input: {
  cardSlug: string;
  qrCode?: string;
  nfcCode?: string;
  eventId?: string;
  source: "qr" | "nfc" | "direct";
  name: string;
  company?: string;
  phone?: string;
  email?: string;
  website?: string;
  interest?: string;
  notes?: string;
  consentGiven: boolean;
}): NetworkingCapture {
  const now = new Date().toISOString();
  const today = now.split("T")[0]!;
  const normEmail = (input.email || "").trim().toLowerCase();
  const normPhone = normalizePhoneDigits(input.phone);

  type ContactRow = {
    id: string;
    name: string;
    company?: string;
    phone?: string;
    email?: string;
    website?: string;
    tags?: string[];
    notes?: string;
    source?: string;
    createdAt?: string;
  };
  const contacts = loadFromStorage<ContactRow[]>("contacts", []);
  const existing = contacts.find((c) => {
    const emailMatch = normEmail && (c.email || "").trim().toLowerCase() === normEmail;
    const phoneMatch = normPhone.length >= 7 && normalizePhoneDigits(c.phone) === normPhone;
    return emailMatch || phoneMatch;
  });

  let contactId: string;
  if (existing) {
    contactId = existing.id;
    const nextTags = Array.from(new Set([...(existing.tags || []), "Networking", "Tarjeta Digital"]));
    const updatedContacts = contacts.map((c) =>
      c.id === existing.id
        ? {
            ...c,
            company: c.company || input.company || "",
            phone: c.phone || input.phone || "",
            email: c.email || input.email || "",
            website: c.website || input.website || "",
            tags: nextTags,
          }
        : c
    );
    saveToStorage("contacts", updatedContacts);
  } else {
    contactId = generateId();
    saveToStorage("contacts", [
      {
        id: contactId,
        name: input.name.trim(),
        company: input.company?.trim() || "",
        phone: input.phone?.trim() || "",
        email: input.email?.trim() || "",
        website: input.website?.trim() || "",
        tags: ["Networking", "Tarjeta Digital"],
        notes: [
          input.website ? `Sitio web: ${input.website.trim()}` : "",
          input.interest ? `Interés: ${input.interest}` : "",
          input.notes || "",
          `Captado vía ${input.source.toUpperCase()} (${input.cardSlug})`,
        ]
          .filter(Boolean)
          .join("\n"),
        source: `networking_${input.source}`,
        createdAt: today,
      },
      ...contacts,
    ]);
  }

  // Add lead to first pipeline stage if not already linked
  type StageRow = { id: string; name: string };
  type LeadRow = {
    id: string;
    title: string;
    contact?: string;
    company?: string;
    value?: number;
    stageId: string;
    source?: string;
    createdAt?: string;
  };
  const stages = loadFromStorage<StageRow[]>("pipeline_stages", []);
  const firstStageId = stages[0]?.id || "new";
  const leads = loadFromStorage<LeadRow[]>("pipeline_leads", []);
  let pipelineLeadId: string | undefined;
  const dupLead = leads.find(
    (l) =>
      (l.contact || "").toLowerCase() === input.name.trim().toLowerCase() &&
      (input.company ? (l.company || "").toLowerCase() === input.company.trim().toLowerCase() : true)
  );
  if (!dupLead) {
    pipelineLeadId = generateId();
    saveToStorage("pipeline_leads", [
      {
        id: pipelineLeadId,
        title: input.interest?.trim() || `Lead Tarjeta: ${input.name.trim()}`,
        contact: input.name.trim(),
        company: input.company?.trim() || "",
        value: 0,
        stageId: firstStageId,
        source: `networking_${input.source}`,
        createdAt: today,
      },
      ...leads,
    ]);
  } else {
    pipelineLeadId = dupLead.id;
  }

  const capture: NetworkingCapture = {
    id: generateId(),
    cardSlug: input.cardSlug,
    qrCode: input.qrCode,
    nfcCode: input.nfcCode,
    eventId: input.eventId,
    source: input.source,
    name: input.name.trim(),
    company: input.company?.trim(),
    phone: input.phone?.trim(),
    email: input.email?.trim(),
    website: input.website?.trim(),
    interest: input.interest?.trim(),
    notes: input.notes?.trim(),
    consentGiven: input.consentGiven,
    consentAt: now,
    contactId,
    pipelineLeadId,
    isDuplicate: Boolean(existing),
    createdAt: now,
  };
  saveNetworkingCaptures([capture, ...loadNetworkingCaptures()]);

  // Update counters
  const cards = loadDigitalCards();
  saveDigitalCards(
    cards.map((c) => (c.slug === input.cardSlug ? { ...c, leadsCaptured: (c.leadsCaptured || 0) + 1 } : c))
  );
  if (input.qrCode) {
    const qrs = loadDynamicQrs();
    saveDynamicQrs(
      qrs.map((q) => (q.code === input.qrCode ? { ...q, conversions: (q.conversions || 0) + 1 } : q))
    );
  }
  if (input.nfcCode) {
    const nfcs = loadNfcCards();
    saveNfcCards(
      nfcs.map((n) => (n.code === input.nfcCode ? { ...n, conversions: (n.conversions || 0) + 1 } : n))
    );
  }
  return capture;
}
