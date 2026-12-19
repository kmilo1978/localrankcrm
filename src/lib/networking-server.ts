import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import {
  DEFAULT_DIGITAL_CARDS,
  DEFAULT_DYNAMIC_QRS,
  DIGITAL_CARDS_KEY,
  DYNAMIC_QRS_KEY,
  NETWORKING_CAPTURES_KEY,
  NFC_CARDS_KEY,
  QR_SCAN_EVENTS_KEY,
  normalizePhoneDigits,
  type DigitalCard,
  type DynamicQrCode,
  type NetworkingCapture,
  type NfcCard,
  type QrScanEvent,
} from "@/lib/networking-store";

const WS_PREFIX = "localrank_ws_default_";

export function wsKey(key: string): string {
  return `${WS_PREFIX}${key}`;
}

export async function getDefaultSyncRow() {
  const db = getDb();
  const configuredOrg = process.env.SYNC_ORG_ID?.trim() || process.env.LETY_ORGANIZATION_ID?.trim();
  let orgId = configuredOrg || "";
  if (!orgId) {
    const orgs = await db
      .select({ id: schema.organization.id })
      .from(schema.organization)
      .orderBy(asc(schema.organization.createdAt))
      .limit(1);
    orgId = orgs[0]?.id || "";
  }
  if (!orgId) return null;

  const rows = await db
    .select()
    .from(schema.crmSyncSnapshot)
    .where(eq(schema.crmSyncSnapshot.organizationId, orgId))
    .limit(1);

  return {
    orgId,
    row: rows[0] || null,
    payload: (rows[0]?.payload as Record<string, unknown> | undefined) || {},
  };
}

export async function saveSyncPayload(orgId: string, payload: Record<string, unknown>, updatedBy = "networking") {
  const db = getDb();
  const sizeBytes = Buffer.byteLength(JSON.stringify(payload), "utf8");
  const now = new Date();
  await db
    .insert(schema.crmSyncSnapshot)
    .values({
      id: `sync_${orgId}`,
      organizationId: orgId,
      payload,
      sizeBytes,
      updatedBy,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: schema.crmSyncSnapshot.organizationId,
      set: {
        payload,
        sizeBytes,
        updatedBy,
        updatedAt: now,
      },
    });
}

function readJsonKey<T>(payload: Record<string, unknown>, key: string, fallback: T): T {
  const raw = payload[wsKey(key)];
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return raw as T;
}

function writeJsonKey<T>(payload: Record<string, unknown>, key: string, value: T) {
  payload[wsKey(key)] = JSON.stringify(value);
}

export async function getPublicCardBySlug(slug: string, incrementView = false): Promise<DigitalCard | null> {
  try {
    const sync = await getDefaultSyncRow();
    if (!sync) {
      return DEFAULT_DIGITAL_CARDS.find((c) => c.slug === slug && c.active) || null;
    }
    const cards = readJsonKey<DigitalCard[]>(sync.payload, DIGITAL_CARDS_KEY, DEFAULT_DIGITAL_CARDS);
    const card = cards.find((c) => c.slug === slug);
    if (!card || !card.active) return null;

    if (incrementView) {
      const updated = cards.map((c) => (c.slug === slug ? { ...c, views: (c.views || 0) + 1 } : c));
      writeJsonKey(sync.payload, DIGITAL_CARDS_KEY, updated);
      await saveSyncPayload(sync.orgId, sync.payload, "card-view").catch(() => undefined);
    }
    return card;
  } catch {
    return DEFAULT_DIGITAL_CARDS.find((c) => c.slug === slug && c.active) || null;
  }
}

export async function incrementCardVcardDownload(slug: string): Promise<void> {
  try {
    const sync = await getDefaultSyncRow();
    if (!sync) return;
    const cards = readJsonKey<DigitalCard[]>(sync.payload, DIGITAL_CARDS_KEY, DEFAULT_DIGITAL_CARDS);
    const exists = cards.some((c) => c.slug === slug);
    if (!exists) return;
    const updated = cards.map((c) =>
      c.slug === slug ? { ...c, vcardDownloads: (c.vcardDownloads || 0) + 1 } : c
    );
    writeJsonKey(sync.payload, DIGITAL_CARDS_KEY, updated);
    await saveSyncPayload(sync.orgId, sync.payload, "card-vcard");
  } catch {
    // Non-fatal metric update
  }
}

export async function resolveDynamicQrAndRecordScan(code: string): Promise<DynamicQrCode | null> {
  try {
    const sync = await getDefaultSyncRow();
    if (!sync) {
      return DEFAULT_DYNAMIC_QRS.find((q) => q.code === code && q.active) || null;
    }
    const qrs = readJsonKey<DynamicQrCode[]>(sync.payload, DYNAMIC_QRS_KEY, DEFAULT_DYNAMIC_QRS);
    const qr = qrs.find((q) => q.code === code);
    if (!qr || !qr.active) return null;

    const updatedQrs = qrs.map((q) => (q.code === code ? { ...q, scans: (q.scans || 0) + 1 } : q));
    writeJsonKey(sync.payload, DYNAMIC_QRS_KEY, updatedQrs);

    const events = readJsonKey<QrScanEvent[]>(sync.payload, QR_SCAN_EVENTS_KEY, []);
    const newEvent: QrScanEvent = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
      qrCode: code,
      source: "qr",
      scannedAt: new Date().toISOString(),
    };
    writeJsonKey(sync.payload, QR_SCAN_EVENTS_KEY, [newEvent, ...events].slice(0, 500));

    await saveSyncPayload(sync.orgId, sync.payload, "qr-scan").catch(() => undefined);
    return qr;
  } catch {
    return DEFAULT_DYNAMIC_QRS.find((q) => q.code === code && q.active) || null;
  }
}

export async function resolveNfcCardAndRecordTap(code: string): Promise<NfcCard | null> {
  try {
    const sync = await getDefaultSyncRow();
    if (!sync) return null;
    const nfcs = readJsonKey<NfcCard[]>(sync.payload, NFC_CARDS_KEY, []);
    const nfc = nfcs.find((n) => n.code === code);
    if (!nfc || !nfc.active) return null;

    const updated = nfcs.map((n) => (n.code === code ? { ...n, taps: (n.taps || 0) + 1 } : n));
    writeJsonKey(sync.payload, NFC_CARDS_KEY, updated);

    const events = readJsonKey<QrScanEvent[]>(sync.payload, QR_SCAN_EVENTS_KEY, []);
    const newEvent: QrScanEvent = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
      qrCode: code,
      source: "nfc",
      scannedAt: new Date().toISOString(),
    };
    writeJsonKey(sync.payload, QR_SCAN_EVENTS_KEY, [newEvent, ...events].slice(0, 500));

    await saveSyncPayload(sync.orgId, sync.payload, "nfc-tap").catch(() => undefined);
    return nfc;
  } catch {
    return null;
  }
}

export async function capturePublicLeadToSupabase(input: {
  cardSlug: string;
  qrCode?: string;
  nfcCode?: string;
  source: "qr" | "nfc" | "direct";
  name: string;
  company?: string;
  phone?: string;
  email?: string;
  website?: string;
  interest?: string;
  notes?: string;
  consentGiven: boolean;
}): Promise<{ ok: boolean; isDuplicate: boolean; captureId: string }> {
  const sync = await getDefaultSyncRow();
  if (!sync) {
    throw new Error("Base de datos no disponible");
  }

  const now = new Date().toISOString();
  const today = now.split("T")[0]!;
  const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

  const normEmail = (input.email || "").trim().toLowerCase();
  const normPhone = normalizePhoneDigits(input.phone);

  type ContactNote = { id: string; content: string; createdAt: string };
  type ContactRow = {
    id: string;
    name: string;
    company?: string;
    role?: string;
    phone?: string;
    email?: string;
    website?: string;
    image?: string;
    archived?: boolean;
    tags?: string[];
    customFields?: Array<{ id: string; label: string; value: string }>;
    notes?: ContactNote[] | string;
    reminders?: Array<{ id: string; text: string; date: string; done: boolean }>;
    source?: string;
    createdAt?: string;
  };
  const captureNoteText = [
    input.website ? `Sitio web: ${input.website.trim()}` : "",
    input.interest ? `Interés: ${input.interest}` : "",
    input.notes || "",
    `Captado vía ${input.source.toUpperCase()} (${input.cardSlug})`,
  ]
    .filter(Boolean)
    .join("\n");
  const captureNoteObj: ContactNote = {
    id: newId(),
    content: captureNoteText,
    createdAt: today,
  };

  const contacts = readJsonKey<ContactRow[]>(sync.payload, "contacts", []);
  const existing = contacts.find((c) => {
    const emailMatch = normEmail && (c.email || "").trim().toLowerCase() === normEmail;
    const phoneMatch = normPhone.length >= 7 && normalizePhoneDigits(c.phone) === normPhone;
    return emailMatch || phoneMatch;
  });

  let contactId: string;
  if (existing) {
    contactId = existing.id;
    const nextTags = Array.from(new Set([...(existing.tags || []), "Networking", "Tarjeta Digital"]));
    const prevNotes: ContactNote[] = Array.isArray(existing.notes)
      ? existing.notes
      : typeof existing.notes === "string" && existing.notes.trim()
        ? [{ id: newId(), content: existing.notes.trim(), createdAt: today }]
        : [];
    const prevCustom = Array.isArray(existing.customFields) ? existing.customFields : [];
    const nextCustom =
      input.website?.trim() && !prevCustom.some((f) => /web|sitio/i.test(f.label))
        ? [...prevCustom, { id: newId(), label: "Sitio web", value: input.website.trim() }]
        : prevCustom;

    writeJsonKey(
      sync.payload,
      "contacts",
      contacts.map((c) =>
        c.id === existing.id
          ? {
              ...c,
              company: c.company || input.company?.trim() || "",
              phone: c.phone || input.phone?.trim() || "",
              email: c.email || input.email?.trim() || "",
              website: c.website || input.website?.trim() || "",
              tags: nextTags,
              customFields: nextCustom,
              notes: [captureNoteObj, ...prevNotes],
            }
          : c
      )
    );
  } else {
    contactId = newId();
    writeJsonKey(sync.payload, "contacts", [
      {
        id: contactId,
        name: input.name.trim(),
        company: input.company?.trim() || "",
        role: "",
        phone: input.phone?.trim() || "",
        email: input.email?.trim() || "",
        website: input.website?.trim() || "",
        image: "",
        archived: false,
        tags: ["Networking", "Tarjeta Digital"],
        customFields: input.website?.trim()
          ? [{ id: newId(), label: "Sitio web", value: input.website.trim() }]
          : [],
        notes: [captureNoteObj],
        reminders: [],
        source: `networking_${input.source}`,
        createdAt: today,
      },
      ...contacts,
    ]);
  }

  // Real Pipeline lead (matches pipeline/page.tsx key "leads" and exact schema)
  type StageRow = { id: string; name: string };
  type RealLeadRow = {
    id: string;
    name: string;
    company: string;
    value: string;
    stageId: string;
    source?: string;
    temperature?: "hot" | "warm" | "cold";
    whatsapp?: string;
    email?: string;
    tags?: string[];
    notes?: ContactNote[];
    reminders?: Array<{ id: string; text: string; date: string; done: boolean }>;
  };
  const stages = readJsonKey<StageRow[]>(sync.payload, "pipeline_stages", []);
  const firstStageId = stages[0]?.id || "s1";
  const leads = readJsonKey<RealLeadRow[]>(sync.payload, "leads", []);
  const dupLead = leads.find(
    (l) =>
      (l.name || "").trim().toLowerCase() === input.name.trim().toLowerCase() ||
      (normEmail && (l.email || "").trim().toLowerCase() === normEmail)
  );
  let pipelineLeadId: string | undefined;
  if (!dupLead) {
    pipelineLeadId = newId();
    writeJsonKey(sync.payload, "leads", [
      {
        id: pipelineLeadId,
        name: input.name.trim(),
        company: input.company?.trim() || "",
        value: "$0",
        stageId: firstStageId,
        source: `Tarjeta / ${input.source.toUpperCase()}`,
        temperature: "warm",
        whatsapp: input.phone?.trim() || "",
        email: input.email?.trim() || "",
        tags: ["Networking", input.source.toUpperCase()],
        notes: [{ id: newId(), content: captureNoteText, createdAt: today }],
        reminders: [],
      },
      ...leads,
    ]);
  } else {
    pipelineLeadId = dupLead.id;
  }

  // Create automatic follow-up task so no QR/NFC lead is missed
  const tasks = readJsonKey<Array<Record<string, unknown>>>(sync.payload, "tasks", []);
  writeJsonKey(sync.payload, "tasks", [
    {
      id: newId(),
      title: `Contactar a ${input.name.trim()} (captado vía ${input.source.toUpperCase()})`,
      status: "pending",
      done: false,
      priority: "alta",
      dueDate: today,
      assignee: "",
      createdAt: today,
    },
    ...tasks,
  ]);

  // Capture record with explicit Ley 1581 consent timestamp
  const captures = readJsonKey<NetworkingCapture[]>(sync.payload, NETWORKING_CAPTURES_KEY, []);
  const captureId = newId();
  const capture: NetworkingCapture = {
    id: captureId,
    cardSlug: input.cardSlug,
    qrCode: input.qrCode,
    nfcCode: input.nfcCode,
    source: input.source,
    name: input.name.trim(),
    company: input.company?.trim(),
    phone: input.phone?.trim(),
    email: input.email?.trim(),
    website: input.website?.trim(),
    interest: input.interest?.trim(),
    notes: input.notes?.trim(),
    consentGiven: true,
    consentAt: now,
    contactId,
    pipelineLeadId,
    isDuplicate: Boolean(existing),
    createdAt: now,
  };
  writeJsonKey(sync.payload, NETWORKING_CAPTURES_KEY, [capture, ...captures].slice(0, 500));

  // Increment card & QR counters
  const cards = readJsonKey<DigitalCard[]>(sync.payload, DIGITAL_CARDS_KEY, DEFAULT_DIGITAL_CARDS);
  writeJsonKey(
    sync.payload,
    DIGITAL_CARDS_KEY,
    cards.map((c) => (c.slug === input.cardSlug ? { ...c, leadsCaptured: (c.leadsCaptured || 0) + 1 } : c))
  );
  if (input.qrCode) {
    const qrs = readJsonKey<DynamicQrCode[]>(sync.payload, DYNAMIC_QRS_KEY, DEFAULT_DYNAMIC_QRS);
    writeJsonKey(
      sync.payload,
      DYNAMIC_QRS_KEY,
      qrs.map((q) => (q.code === input.qrCode ? { ...q, conversions: (q.conversions || 0) + 1 } : q))
    );
  }
  if (input.nfcCode) {
    const nfcs = readJsonKey<NfcCard[]>(sync.payload, NFC_CARDS_KEY, []);
    writeJsonKey(
      sync.payload,
      NFC_CARDS_KEY,
      nfcs.map((n) => (n.code === input.nfcCode ? { ...n, conversions: (n.conversions || 0) + 1 } : n))
    );
  }

  await saveSyncPayload(sync.orgId, sync.payload, "networking-capture");
  return { ok: true, isDuplicate: Boolean(existing), captureId };
}
