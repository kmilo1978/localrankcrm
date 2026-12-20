"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  ImagePlus,
  Plus,
  QrCode,
  ScanLine,
  Share2,
  ShieldCheck,
  Smartphone,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { generateId } from "@/lib/local-storage";
import {
  DEFAULT_CONSENT_TEXT,
  QR_PRESET_BG_COLORS,
  QR_PRESET_FG_COLORS,
  TEMPLATE_LABELS,
  buildCardUrl,
  buildNfcRedirectUrl,
  buildQrRedirectUrl,
  buildVCard,
  compressImageFile,
  loadDigitalCards,
  loadDynamicQrs,
  loadNetworkingCaptures,
  loadNetworkingEvents,
  loadNfcCards,
  saveDigitalCards,
  saveDynamicQrs,
  saveNetworkingEvents,
  saveNfcCards,
  slugify,
  type CardTemplate,
  type DigitalCard,
  type DynamicQrCode,
  type EventStatus,
  type NetworkingCapture,
  type NetworkingEvent,
  type NfcCard,
  type QrTargetType,
} from "@/lib/networking-store";
import { QrCodeView } from "@/components/qr-code-view";
import { DigitalCardPreviewModal } from "@/components/digital-card-preview";
import { ShareCardModal } from "@/components/share-card-modal";
import { UnifiedScannerModal } from "@/components/unified-scanner-modal";
import { PhoneCodeInput } from "@/components/phone-code-input";
import { QrScannerModal } from "@/components/qr-scanner-modal";

type Tab = "cards" | "qrs" | "nfc" | "events" | "captures";

export default function NetworkingPage() {
  const [tab, setTab] = useState<Tab>("cards");
  const [cards, setCards] = useState<DigitalCard[]>([]);
  const [qrs, setQrs] = useState<DynamicQrCode[]>([]);
  const [nfcCards, setNfcCards] = useState<NfcCard[]>([]);
  const [events, setEvents] = useState<NetworkingEvent[]>([]);
  const [captures, setCaptures] = useState<NetworkingCapture[]>([]);
  const [showNewNfc, setShowNewNfc] = useState(false);
  const [nfcForm, setNfcForm] = useState({ label: "", code: "", cardSlug: "", notes: "" });
  const [showEventForm, setShowEventForm] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventForm, setEventForm] = useState<{
    name: string;
    date: string;
    location: string;
    campaign: string;
    budget: string;
    revenue: string;
    salesCount: string;
    status: EventStatus;
    notes: string;
  }>({
    name: "",
    date: "",
    location: "",
    campaign: "",
    budget: "0",
    revenue: "0",
    salesCount: "0",
    status: "activo",
    notes: "",
  });
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [showNewQr, setShowNewQr] = useState(false);
  const [editingQrId, setEditingQrId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [origin, setOrigin] = useState("");
  const [previewCardId, setPreviewCardId] = useState<string | null>(null);
  const [shareCardId, setShareCardId] = useState<string | null>(null);
  const [showUnifiedScanner, setShowUnifiedScanner] = useState(false);
  const [servicesDraft, setServicesDraft] = useState("");
  const [cardTagsDraft, setCardTagsDraft] = useState("");
  const [cardTagFilter, setCardTagFilter] = useState("all");

  const [qrForm, setQrForm] = useState<{
    label: string;
    code: string;
    type: QrTargetType;
    targetId: string;
    destinationUrl: string;
    utmSource: string;
    utmMedium: string;
    utmCampaign: string;
    fgColor: string;
    bgColor: string;
    logoUrl: string;
  }>({
    label: "",
    code: "",
    type: "card",
    targetId: "",
    destinationUrl: "",
    utmSource: "qr",
    utmMedium: "networking",
    utmCampaign: "",
    fgColor: "#00288e",
    bgColor: "#ffffff",
    logoUrl: "",
  });

  useEffect(() => {
    setOrigin(window.location.origin);
    const loadedCards = loadDigitalCards();
    const loadedQrs = loadDynamicQrs();
    const loadedNfcs = loadNfcCards();
    const loadedEvents = loadNetworkingEvents();
    const loadedCaptures = loadNetworkingCaptures();
    setCards(loadedCards);
    setQrs(loadedQrs);
    setNfcCards(loadedNfcs);
    setEvents(loadedEvents);
    setCaptures(loadedCaptures);
    // Persist starter card/QR once so Supabase sync picks them up automatically
    saveDigitalCards(loadedCards);
    saveDynamicQrs(loadedQrs);
  }, []);

  function updateEvents(next: NetworkingEvent[]) {
    setEvents(next);
    saveNetworkingEvents(next);
  }

  function openNewEventForm() {
    setEditingEventId(null);
    setEventForm({
      name: "",
      date: new Date().toISOString().split("T")[0]!,
      location: "",
      campaign: "",
      budget: "0",
      revenue: "0",
      salesCount: "0",
      status: "activo",
      notes: "",
    });
    setShowEventForm(true);
  }

  function openEditEventForm(ev: NetworkingEvent) {
    setEditingEventId(ev.id);
    setEventForm({
      name: ev.name,
      date: ev.date,
      location: ev.location || "",
      campaign: ev.campaign,
      budget: String(ev.budget || 0),
      revenue: String(ev.revenue || 0),
      salesCount: String(ev.salesCount || 0),
      status: ev.status,
      notes: ev.notes || "",
    });
    setShowEventForm(true);
  }

  function saveEventForm() {
    if (!eventForm.name.trim()) {
      notify("Escribe el nombre del evento o feria");
      return;
    }
    const campaign = slugify(eventForm.campaign.trim() || eventForm.name.trim()) || "evento";
    const budget = Math.max(0, Number(eventForm.budget) || 0);
    const revenue = Math.max(0, Number(eventForm.revenue) || 0);
    const salesCount = Math.max(0, Math.round(Number(eventForm.salesCount) || 0));

    if (editingEventId) {
      updateEvents(
        events.map((ev) =>
          ev.id === editingEventId
            ? {
                ...ev,
                name: eventForm.name.trim(),
                date: eventForm.date || ev.date,
                location: eventForm.location.trim(),
                campaign,
                budget,
                revenue,
                salesCount,
                status: eventForm.status,
                notes: eventForm.notes.trim(),
              }
            : ev
        )
      );
      notify("Evento actualizado");
    } else {
      const created: NetworkingEvent = {
        id: generateId(),
        name: eventForm.name.trim(),
        date: eventForm.date || new Date().toISOString().split("T")[0]!,
        location: eventForm.location.trim(),
        campaign,
        budget,
        revenue,
        salesCount,
        status: eventForm.status,
        notes: eventForm.notes.trim(),
        createdAt: new Date().toISOString().split("T")[0]!,
      };
      updateEvents([created, ...events]);
      notify("Evento creado. Ya puedes generar su QR para medir el ROI.");
    }
    setShowEventForm(false);
    setEditingEventId(null);
  }

  function deleteEvent(id: string) {
    if (!confirm("¿Eliminar este evento?")) return;
    updateEvents(events.filter((ev) => ev.id !== id));
    notify("Evento eliminado");
  }

  function createQrForEvent(ev: NetworkingEvent) {
    const defaultSlug = cards[0]?.slug || "localrank";
    setEditingQrId(null);
    setQrForm({
      label: `QR ${ev.name}`,
      code: slugify(`qr-${ev.campaign}`),
      type: "card",
      targetId: defaultSlug,
      destinationUrl: `/c/${defaultSlug}?src=qr`,
      utmSource: "qr",
      utmMedium: "evento",
      utmCampaign: ev.campaign,
      fgColor: "#00288e",
      bgColor: "#ffffff",
      logoUrl: "",
    });
    setTab("qrs");
    setShowNewQr(true);
  }

  function updateNfcCards(next: NfcCard[]) {
    setNfcCards(next);
    saveNfcCards(next);
  }

  function createNfcCard() {
    if (!nfcForm.label.trim()) {
      notify("Escribe un nombre para la tarjeta NFC");
      return;
    }
    const targetSlug = nfcForm.cardSlug || cards[0]?.slug || "localrank";
    let code = slugify(nfcForm.code.trim() || nfcForm.label.trim()) || `nfc-${Date.now().toString(36).slice(-4)}`;
    if (nfcCards.some((n) => n.code === code)) {
      code = `${code}-${Math.random().toString(36).slice(2, 5)}`;
    }
    const newNfc: NfcCard = {
      id: generateId(),
      code,
      label: nfcForm.label.trim(),
      cardSlug: targetSlug,
      destinationUrl: `/c/${targetSlug}?src=nfc&nfc=${code}`,
      active: true,
      taps: 0,
      conversions: 0,
      notes: nfcForm.notes.trim(),
      createdAt: new Date().toISOString().split("T")[0]!,
    };
    updateNfcCards([newNfc, ...nfcCards]);
    setNfcForm({ label: "", code: "", cardSlug: targetSlug, notes: "" });
    setShowNewNfc(false);
    notify("Enlace NFC creado. Cópialo para grabarlo en tu tarjeta.");
  }

  function toggleNfcActive(id: string) {
    updateNfcCards(nfcCards.map((n) => (n.id === id ? { ...n, active: !n.active } : n)));
  }

  function deleteNfcCard(id: string) {
    if (!confirm("¿Eliminar esta tarjeta NFC?")) return;
    updateNfcCards(nfcCards.filter((n) => n.id !== id));
    notify("Tarjeta NFC eliminada");
  }

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2500);
  }

  function updateCards(next: DigitalCard[]) {
    setCards(next);
    saveDigitalCards(next);
  }

  function updateQrs(next: DynamicQrCode[]) {
    setQrs(next);
    saveDynamicQrs(next);
  }

  const selectedCard = cards.find((c) => c.id === selectedCardId) || null;

  useEffect(() => {
    if (selectedCard) {
      setServicesDraft((selectedCard.services || []).join(", "));
      setCardTagsDraft((selectedCard.tags || []).join(", "));
    }
  }, [selectedCardId]); // eslint-disable-line react-hooks/exhaustive-deps

  function duplicateCard(card: DigitalCard) {
    const newId = generateId();
    const newSlug = slugify(`${card.slug}-${Date.now().toString(36).slice(-3)}`);
    const copy: DigitalCard = {
      ...card,
      id: newId,
      slug: newSlug,
      name: `${card.name} (copia)`,
      views: 0,
      vcardDownloads: 0,
      leadsCaptured: 0,
      tags: [...(card.tags || [])],
      services: [...(card.services || [])],
      socialLinks: { ...(card.socialLinks || {}) },
      createdAt: new Date().toISOString().split("T")[0]!,
      updatedAt: new Date().toISOString(),
    };
    updateCards([copy, ...cards]);
    setSelectedCardId(copy.id);
    notify("Perfil duplicado. Edita su nombre, etiqueta o enlace.");
  }

  const allCardTags = Array.from(
    new Set(cards.flatMap((c) => c.tags || []).map((t) => t.trim()).filter(Boolean))
  );
  const filteredCards =
    cardTagFilter === "all"
      ? cards
      : cards.filter((c) => (c.tags || []).includes(cardTagFilter));

  function createCard() {
    const num = cards.length + 1;
    const slug = slugify(`tarjeta-${num}-${Date.now().toString(36).slice(-3)}`);
    const newCard: DigitalCard = {
      id: generateId(),
      slug,
      active: true,
      template: "marca",
      primaryColor: "#00288e",
      name: `Nueva Tarjeta ${num}`,
      role: "Asesor Comercial",
      company: "LocalRank",
      bio: "",
      phone: "",
      whatsapp: "",
      email: "",
      website: "",
      location: "",
      bookingUrl: "",
      services: [],
      socialLinks: {},
      consentText: DEFAULT_CONSENT_TEXT,
      views: 0,
      vcardDownloads: 0,
      leadsCaptured: 0,
      createdAt: new Date().toISOString().split("T")[0]!,
      updatedAt: new Date().toISOString(),
    };
    const next = [newCard, ...cards];
    updateCards(next);
    setSelectedCardId(newCard.id);
    notify("Tarjeta creada. Edítala y guarda cambios.");
  }

  function patchCard(id: string, patch: Partial<DigitalCard>) {
    const next = cards.map((c) =>
      c.id === id ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c
    );
    updateCards(next);
  }

  function deleteCard(id: string) {
    if (!confirm("¿Eliminar esta tarjeta digital?")) return;
    const next = cards.filter((c) => c.id !== id);
    updateCards(next);
    if (selectedCardId === id) setSelectedCardId(null);
    notify("Tarjeta eliminada");
  }

  function downloadVCardFile(card: DigitalCard) {
    const vcf = buildVCard(card);
    const blob = new Blob([vcf], { type: "text/vcard;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slugify(card.name || card.slug) || "contacto"}.vcf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function copyText(text: string, label: string) {
    navigator.clipboard.writeText(text).then(() => notify(`${label} copiado`));
  }

  function openNewQrForm() {
    setEditingQrId(null);
    const defaultSlug = cards[0]?.slug || "localrank";
    setQrForm({
      label: "",
      code: "",
      type: "card",
      targetId: defaultSlug,
      destinationUrl: `/c/${defaultSlug}?src=qr`,
      utmSource: "qr",
      utmMedium: "networking",
      utmCampaign: "",
      fgColor: "#00288e",
      bgColor: "#ffffff",
      logoUrl: "",
    });
    setShowNewQr(true);
  }

  function openEditQrForm(qr: DynamicQrCode) {
    setEditingQrId(qr.id);
    setQrForm({
      label: qr.label,
      code: qr.code,
      type: qr.type,
      targetId: qr.targetId || "",
      destinationUrl: qr.destinationUrl,
      utmSource: qr.utmSource || "qr",
      utmMedium: qr.utmMedium || "networking",
      utmCampaign: qr.utmCampaign || "",
      fgColor: qr.fgColor || "#00288e",
      bgColor: qr.bgColor || "#ffffff",
      logoUrl: qr.logoUrl || "",
    });
    setShowNewQr(true);
  }

  async function handleCardImageUpload(
    cardId: string,
    field: "photoUrl" | "logoUrl",
    file: File
  ) {
    try {
      const isLogo = field === "logoUrl";
      const dataUrl = await compressImageFile(
        file,
        isLogo ? 400 : 500,
        isLogo ? 160 : 500,
        isLogo
      );
      patchCard(cardId, { [field]: dataUrl });
      notify(isLogo ? "Logo cargado" : "Foto de perfil cargada");
    } catch {
      notify("No se pudo cargar la imagen. Usa JPG, PNG o WebP.");
    }
  }

  async function handleQrLogoUpload(file: File) {
    try {
      const dataUrl = await compressImageFile(file, 300, 300, true);
      setQrForm((prev) => ({ ...prev, logoUrl: dataUrl }));
      notify("Imagen del QR cargada");
    } catch {
      notify("No se pudo cargar la imagen. Usa PNG, JPG o WebP.");
    }
  }

  function saveQrForm() {
    if (!qrForm.label.trim()) {
      notify("Escribe un nombre para el QR");
      return;
    }

    let destination = qrForm.destinationUrl.trim();
    if (qrForm.type === "card" && qrForm.targetId) {
      destination = `/c/${qrForm.targetId}?src=qr`;
    } else if (qrForm.type === "whatsapp" && qrForm.destinationUrl.trim()) {
      const digits = qrForm.destinationUrl.replace(/\D/g, "");
      if (digits && !qrForm.destinationUrl.startsWith("http")) {
        destination = `https://wa.me/${digits}`;
      }
    }

    if (!destination) {
      notify("Ingresa el destino del QR");
      return;
    }

    if (editingQrId) {
      const next = qrs.map((q) =>
        q.id === editingQrId
          ? {
              ...q,
              label: qrForm.label.trim(),
              type: qrForm.type,
              targetId: qrForm.targetId,
              destinationUrl: destination,
              utmSource: qrForm.utmSource.trim() || "qr",
              utmMedium: qrForm.utmMedium.trim() || "networking",
              utmCampaign: qrForm.utmCampaign.trim(),
              fgColor: qrForm.fgColor,
              bgColor: qrForm.bgColor,
              logoUrl: qrForm.logoUrl || undefined,
            }
          : q
      );
      updateQrs(next);
      notify("QR actualizado sin cambiar el código impreso");
    } else {
      const rawCode = qrForm.code.trim() || qrForm.label.trim();
      let code = slugify(rawCode) || `qr-${Date.now().toString(36).slice(-4)}`;
      if (qrs.some((q) => q.code === code)) {
        code = `${code}-${Math.random().toString(36).slice(2, 5)}`;
      }
      const newQr: DynamicQrCode = {
        id: generateId(),
        code,
        label: qrForm.label.trim(),
        type: qrForm.type,
        targetId: qrForm.targetId,
        destinationUrl: destination,
        utmSource: qrForm.utmSource.trim() || "qr",
        utmMedium: qrForm.utmMedium.trim() || "networking",
        utmCampaign: qrForm.utmCampaign.trim(),
        fgColor: qrForm.fgColor,
        bgColor: qrForm.bgColor,
        logoUrl: qrForm.logoUrl || undefined,
        scans: 0,
        conversions: 0,
        active: true,
        createdAt: new Date().toISOString().split("T")[0]!,
      };
      updateQrs([newQr, ...qrs]);
      notify("QR dinámico creado");
    }
    setShowNewQr(false);
    setEditingQrId(null);
  }

  function deleteQr(id: string) {
    if (!confirm("¿Eliminar este código QR?")) return;
    updateQrs(qrs.filter((q) => q.id !== id));
    notify("QR eliminado");
  }

  const totalViews = cards.reduce((s, c) => s + (c.views || 0), 0);
  const totalScans = qrs.reduce((s, q) => s + (q.scans || 0), 0);
  const totalTaps = nfcCards.reduce((s, n) => s + (n.taps || 0), 0);
  const totalCaptures = captures.length;
  const activeCards = cards.filter((c) => c.active).length;

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6 pb-24 md:pb-6">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <QrCode className="h-6 w-6 text-brand" />
              Networking IA: Tarjetas y QR
            </h1>
            <p className="text-sm text-muted-foreground">
              Crea tarjetas digitales, códigos QR dinámicos y capta prospectos directo a tu CRM.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setTab("cards");
                createCard();
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              <Plus className="h-4 w-4" /> Nueva tarjeta
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("qrs");
                openNewQrForm();
              }}
              className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3.5 py-2 text-xs font-semibold hover:bg-muted"
            >
              <QrCode className="h-4 w-4" /> Nuevo QR
            </button>
            <button
              type="button"
              onClick={() => setShowUnifiedScanner(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <ScanLine className="h-3.5 w-3.5" /> Escáner 3-en-1
            </button>
            <button
              type="button"
              onClick={() => setShowQrScanner(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <QrCode className="h-3.5 w-3.5" /> Escanear QR
            </button>
            <Link
              href="/preview/ocr"
              className="inline-flex items-center gap-1.5 rounded-md border border-brand/30 bg-brand/5 px-3.5 py-2 text-xs font-semibold text-brand hover:bg-brand/10"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Escanear tarjeta (OCR)
            </Link>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Tarjetas activas</p>
            <p className="mt-1 text-2xl font-bold">{activeCards}</p>
          </div>
          <div className="rounded-lg border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Vistas de tarjetas</p>
            <p className="mt-1 text-2xl font-bold">{totalViews}</p>
          </div>
          <div className="rounded-lg border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Escaneos QR / Toques NFC</p>
            <p className="mt-1 text-2xl font-bold">{totalScans} / {totalTaps}</p>
          </div>
          <div className="rounded-lg border bg-card p-3.5">
            <p className="text-xs text-muted-foreground">Contactos captados</p>
            <p className="mt-1 text-2xl font-bold">{totalCaptures}</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b pb-3">
          <button
            type="button"
            onClick={() => setTab("cards")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === "cards" ? "bg-brand text-white" : "border bg-card hover:bg-muted"
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" /> Tarjetas digitales ({cards.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("qrs")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === "qrs" ? "bg-brand text-white" : "border bg-card hover:bg-muted"
            }`}
          >
            <QrCode className="h-3.5 w-3.5" /> Códigos QR dinámicos ({qrs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("nfc")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === "nfc" ? "bg-brand text-white" : "border bg-card hover:bg-muted"
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" /> Tarjetas NFC ({nfcCards.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("events")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === "events" ? "bg-brand text-white" : "border bg-card hover:bg-muted"
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5" /> Eventos y ROI ({events.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("captures")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === "captures" ? "bg-brand text-white" : "border bg-card hover:bg-muted"
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" /> Contactos captados ({captures.length})
          </button>
        </div>

        {/* TAB 1: DIGITAL CARDS */}
        {tab === "cards" && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* List */}
            <div className={`space-y-3 lg:col-span-5 ${selectedCard ? "hidden lg:block" : "block"}`}>
              {allCardTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCardTagFilter("all")}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      cardTagFilter === "all" ? "bg-brand text-white" : "border bg-card hover:bg-muted"
                    }`}
                  >
                    Todas ({cards.length})
                  </button>
                  {allCardTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setCardTagFilter(tag)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                        cardTagFilter === tag ? "bg-brand text-white" : "border bg-card hover:bg-muted"
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              )}
              {filteredCards.map((card) => {
                const publicUrl = buildCardUrl(card.slug, origin);
                const active = selectedCardId === card.id;
                return (
                  <div
                    key={card.id}
                    onClick={() => setSelectedCardId(card.id)}
                    className={`cursor-pointer rounded-xl border bg-card p-4 transition-colors hover:border-brand/60 ${
                      active ? "border-brand ring-1 ring-brand" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-bold">{card.name}</h3>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              card.active
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {card.active ? "Activa" : "Pausada"}
                          </span>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {[card.role, card.company].filter(Boolean).join(" · ") || "Sin cargo"}
                        </p>
                        <p className="mt-1 truncate text-[11px] text-brand">/c/{card.slug}</p>
                        {(card.tags || []).length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {(card.tags || []).map((t) => (
                              <span
                                key={t}
                                className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-semibold text-brand"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteCard(card.id);
                        }}
                        className="rounded p-1 text-muted-foreground hover:bg-red-50 hover:text-red-600"
                        title="Eliminar tarjeta"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                      <span>{card.views || 0} vistas</span>
                      <span>{card.vcardDownloads || 0} vCard</span>
                      <span>{card.leadsCaptured || 0} leads</span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setPreviewCardId(card.id)}
                        className="inline-flex items-center gap-1 rounded border border-brand/40 bg-brand/5 px-2 py-1 text-[11px] font-semibold text-brand hover:bg-brand/10"
                      >
                        <Eye className="h-3 w-3" /> Vista previa
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareCardId(card.id)}
                        className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <Share2 className="h-3 w-3" /> Compartir
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(publicUrl, "Enlace de tarjeta")}
                        className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium hover:bg-muted"
                      >
                        <Copy className="h-3 w-3" /> Copiar enlace
                      </button>
                      <a
                        href={`/c/${card.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium hover:bg-muted"
                      >
                        <ExternalLink className="h-3 w-3" /> Abrir
                      </a>
                      <button
                        type="button"
                        onClick={() => downloadVCardFile(card)}
                        className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium hover:bg-muted"
                      >
                        <Download className="h-3 w-3" /> vCard
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateCard(card)}
                        className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium hover:bg-muted"
                      >
                        <Plus className="h-3 w-3" /> Duplicar
                      </button>
                    </div>
                  </div>
                );
              })}
              {cards.length === 0 && (
                <div className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">
                  Aún no tienes tarjetas digitales. Crea la primera con el botón «Nueva tarjeta».
                </div>
              )}
            </div>

            {/* Editor */}
            <div className={`lg:col-span-7 ${selectedCard ? "block" : "hidden lg:block"}`}>
              {selectedCard ? (
                <div className="rounded-xl border bg-card p-4 md:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedCardId(null)}
                        className="rounded border px-2.5 py-1 text-xs hover:bg-muted lg:hidden"
                      >
                        ← Volver
                      </button>
                      <h2 className="text-sm font-bold">Editar tarjeta digital</h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium">
                        <input
                          type="checkbox"
                          checked={selectedCard.active}
                          onChange={(e) => patchCard(selectedCard.id, { active: e.target.checked })}
                        />
                        Activa
                      </label>
                      <a
                        href={`/c/${selectedCard.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Ver en vivo
                      </a>
                    </div>
                  </div>

                  {/* Imágenes de la tarjeta */}
                  <div className="grid grid-cols-1 gap-3 rounded-lg border bg-muted/30 p-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold">Foto de perfil</label>
                      <p className="text-[11px] text-muted-foreground">
                        Tamaño recomendado: <strong>500 × 500 px</strong> (cuadrada 1:1, JPG/PNG/WebP).
                      </p>
                      <div className="flex items-center gap-2">
                        {selectedCard.photoUrl && (
                          <img
                            src={selectedCard.photoUrl}
                            alt="Foto de perfil"
                            className="h-12 w-12 shrink-0 rounded-full border object-cover"
                          />
                        )}
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted">
                          <ImagePlus className="h-3.5 w-3.5" /> Subir foto
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleCardImageUpload(selectedCard.id, "photoUrl", file);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        {selectedCard.photoUrl && (
                          <button
                            type="button"
                            onClick={() => patchCard(selectedCard.id, { photoUrl: "" })}
                            className="rounded p-1 text-red-600 hover:bg-red-50"
                            title="Quitar foto"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-semibold">Logo de la empresa</label>
                      <p className="text-[11px] text-muted-foreground">
                        Tamaño recomendado: <strong>400 × 160 px</strong> (horizontal, PNG transparente).
                      </p>
                      <div className="flex items-center gap-2">
                        {selectedCard.logoUrl && (
                          <img
                            src={selectedCard.logoUrl}
                            alt="Logo"
                            className="h-10 max-w-[100px] shrink-0 rounded border bg-white object-contain p-1"
                          />
                        )}
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted">
                          <ImagePlus className="h-3.5 w-3.5" /> Subir logo
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleCardImageUpload(selectedCard.id, "logoUrl", file);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        {selectedCard.logoUrl && (
                          <button
                            type="button"
                            onClick={() => patchCard(selectedCard.id, { logoUrl: "" })}
                            className="rounded p-1 text-red-600 hover:bg-red-50"
                            title="Quitar logo"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium">Nombre completo</label>
                      <input
                        value={selectedCard.name}
                        onChange={(e) => patchCard(selectedCard.id, { name: e.target.value })}
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">Enlace único (slug)</label>
                      <input
                        value={selectedCard.slug}
                        onChange={(e) =>
                          patchCard(selectedCard.id, { slug: slugify(e.target.value) || selectedCard.slug })
                        }
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">Cargo</label>
                      <input
                        value={selectedCard.role}
                        onChange={(e) => patchCard(selectedCard.id, { role: e.target.value })}
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">Empresa</label>
                      <input
                        value={selectedCard.company}
                        onChange={(e) => patchCard(selectedCard.id, { company: e.target.value })}
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">Teléfono</label>
                      <PhoneCodeInput
                        value={selectedCard.phone || ""}
                        onChange={(val) => patchCard(selectedCard.id, { phone: val })}
                        placeholder="300 000 0000"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">WhatsApp</label>
                      <PhoneCodeInput
                        value={selectedCard.whatsapp || ""}
                        onChange={(val) => patchCard(selectedCard.id, { whatsapp: val })}
                        placeholder="300 000 0000"
                        digitsOnly
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">Correo</label>
                      <input
                        value={selectedCard.email || ""}
                        onChange={(e) => patchCard(selectedCard.id, { email: e.target.value })}
                        type="email"
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">Sitio web</label>
                      <input
                        value={selectedCard.website || ""}
                        onChange={(e) => patchCard(selectedCard.id, { website: e.target.value })}
                        placeholder="https://tuempresa.com"
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">Ubicación</label>
                      <input
                        value={selectedCard.location || ""}
                        onChange={(e) => patchCard(selectedCard.id, { location: e.target.value })}
                        placeholder="Medellín, Colombia"
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">Enlace para agendar cita</label>
                      <input
                        value={selectedCard.bookingUrl || ""}
                        onChange={(e) => patchCard(selectedCard.id, { bookingUrl: e.target.value })}
                        placeholder="https://cal.com/tu-usuario"
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">Diseño / plantilla</label>
                      <select
                        value={selectedCard.template}
                        onChange={(e) =>
                          patchCard(selectedCard.id, { template: e.target.value as CardTemplate })
                        }
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      >
                        {(Object.keys(TEMPLATE_LABELS) as CardTemplate[]).map((tpl) => (
                          <option key={tpl} value={tpl}>
                            {TEMPLATE_LABELS[tpl]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">Color principal</label>
                      <div className="mb-1.5 flex flex-wrap gap-1.5">
                        {QR_PRESET_FG_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => patchCard(selectedCard.id, { primaryColor: c })}
                            className={`h-6 w-6 rounded-full border-2 transition-transform ${
                              selectedCard.primaryColor.toLowerCase() === c
                                ? "scale-110 border-foreground"
                                : "border-transparent"
                            }`}
                            style={{ backgroundColor: c }}
                            title={c}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={selectedCard.primaryColor}
                          onChange={(e) => patchCard(selectedCard.id, { primaryColor: e.target.value })}
                          className="h-9 w-12 cursor-pointer rounded border"
                        />
                        <input
                          value={selectedCard.primaryColor}
                          onChange={(e) => patchCard(selectedCard.id, { primaryColor: e.target.value })}
                          className="flex-1 rounded-md border bg-background px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium">Presentación breve</label>
                    <textarea
                      rows={2}
                      value={selectedCard.bio}
                      onChange={(e) => patchCard(selectedCard.id, { bio: e.target.value })}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium">
                      Servicios (separados por coma)
                    </label>
                    <input
                      value={servicesDraft}
                      onChange={(e) => {
                        setServicesDraft(e.target.value);
                        patchCard(selectedCard.id, {
                          services: e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        });
                      }}
                      placeholder="SEO Local, CRM, WhatsApp, Consultoría"
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium">
                      Etiquetas del perfil (separadas por coma)
                    </label>
                    <input
                      value={cardTagsDraft}
                      onChange={(e) => {
                        setCardTagsDraft(e.target.value);
                        patchCard(selectedCard.id, {
                          tags: e.target.value
                            .split(",")
                            .map((t) => t.trim())
                            .filter(Boolean),
                        });
                      }}
                      placeholder="Ventas, Medellín, Feria 2026, Director"
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
                    <p className="text-xs font-semibold">Redes sociales (todas opcionales)</p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium">Instagram (URL)</label>
                        <input
                          value={selectedCard.socialLinks?.instagram || ""}
                          onChange={(e) =>
                            patchCard(selectedCard.id, {
                              socialLinks: { ...selectedCard.socialLinks, instagram: e.target.value },
                            })
                          }
                          placeholder="https://instagram.com/tuusuario"
                          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">LinkedIn (URL)</label>
                        <input
                          value={selectedCard.socialLinks?.linkedin || ""}
                          onChange={(e) =>
                            patchCard(selectedCard.id, {
                              socialLinks: { ...selectedCard.socialLinks, linkedin: e.target.value },
                            })
                          }
                          placeholder="https://linkedin.com/in/tuusuario"
                          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">Facebook (URL)</label>
                        <input
                          value={selectedCard.socialLinks?.facebook || ""}
                          onChange={(e) =>
                            patchCard(selectedCard.id, {
                              socialLinks: { ...selectedCard.socialLinks, facebook: e.target.value },
                            })
                          }
                          placeholder="https://facebook.com/tupagina"
                          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">TikTok (URL)</label>
                        <input
                          value={selectedCard.socialLinks?.tiktok || ""}
                          onChange={(e) =>
                            patchCard(selectedCard.id, {
                              socialLinks: { ...selectedCard.socialLinks, tiktok: e.target.value },
                            })
                          }
                          placeholder="https://tiktok.com/@tuusuario"
                          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">X / Twitter (URL)</label>
                        <input
                          value={selectedCard.socialLinks?.x || ""}
                          onChange={(e) =>
                            patchCard(selectedCard.id, {
                              socialLinks: { ...selectedCard.socialLinks, x: e.target.value },
                            })
                          }
                          placeholder="https://x.com/tuusuario"
                          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">YouTube (URL del canal)</label>
                        <input
                          value={selectedCard.socialLinks?.youtube || ""}
                          onChange={(e) =>
                            patchCard(selectedCard.id, {
                              socialLinks: { ...selectedCard.socialLinks, youtube: e.target.value },
                            })
                          }
                          placeholder="https://youtube.com/@tucanal"
                          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Linktree-style customization */}
                  <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
                    <p className="text-xs font-semibold">Personalización estilo Linktree (opcional)</p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium">Estilo de botones</label>
                        <select
                          value={selectedCard.buttonStyle || "solid"}
                          onChange={(e) =>
                            patchCard(selectedCard.id, {
                              buttonStyle: e.target.value as "solid" | "outline" | "glass" | "hard-shadow",
                            })
                          }
                          className="w-full rounded-md border bg-background px-3 py-2 text-xs"
                        >
                          <option value="solid">Sólido (color lleno)</option>
                          <option value="hard-shadow">Sombra dura (estilo Linktree)</option>
                          <option value="outline">Contorno (borde)</option>
                          <option value="glass">Cristal (suave)</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">Forma de botones</label>
                        <select
                          value={selectedCard.buttonShape || "rounded"}
                          onChange={(e) =>
                            patchCard(selectedCard.id, {
                              buttonShape: e.target.value as "square" | "rounded" | "pill",
                            })
                          }
                          className="w-full rounded-md border bg-background px-3 py-2 text-xs"
                        >
                          <option value="square">Cuadrada</option>
                          <option value="rounded">Esquinas suaves</option>
                          <option value="pill">Píldora (redonda)</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">Tipo de letra</label>
                        <select
                          value={selectedCard.fontStyle || "modern"}
                          onChange={(e) =>
                            patchCard(selectedCard.id, {
                              fontStyle: e.target.value as "modern" | "classic" | "mono",
                            })
                          }
                          className="w-full rounded-md border bg-background px-3 py-2 text-xs"
                        >
                          <option value="modern">Moderna</option>
                          <option value="classic">Elegante (serif)</option>
                          <option value="mono">Técnica (mono)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium">Video de YouTube incrustado</label>
                        <input
                          value={selectedCard.youtubeUrl || ""}
                          onChange={(e) => patchCard(selectedCard.id, { youtubeUrl: e.target.value })}
                          placeholder="https://youtube.com/watch?v=..."
                          className="w-full rounded-md border bg-background px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">Ubicación en Google Maps (URL)</label>
                        <input
                          value={selectedCard.mapsUrl || ""}
                          onChange={(e) => patchCard(selectedCard.id, { mapsUrl: e.target.value })}
                          placeholder="https://maps.app.goo.gl/..."
                          className="w-full rounded-md border bg-background px-3 py-2 text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium">Título del calendario / embed</label>
                        <input
                          value={selectedCard.embedTitle || ""}
                          onChange={(e) => patchCard(selectedCard.id, { embedTitle: e.target.value })}
                          placeholder="Agenda una llamada"
                          className="w-full rounded-md border bg-background px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-medium">Calendario o código &lt;iframe&gt; (Calendly, Cal.com, Google Calendar, Tally...)</label>
                        <textarea
                          value={selectedCard.embedUrl || ""}
                          onChange={(e) => patchCard(selectedCard.id, { embedUrl: e.target.value })}
                          placeholder='Pega una URL https://... o un código <iframe src="https://..."></iframe>'
                          rows={2}
                          className="w-full rounded-md border bg-background px-3 py-2 text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <label className="cursor-pointer rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent">
                        Subir imagen de fondo (opcional)
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (file.size > 1_200_000) {
                              notify("Usa una imagen más liviana (máx. 1.2 MB)");
                              return;
                            }
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === "string") {
                                patchCard(selectedCard.id, { backgroundUrl: reader.result });
                              }
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                      {selectedCard.backgroundUrl && (
                        <button
                          type="button"
                          onClick={() => patchCard(selectedCard.id, { backgroundUrl: "" })}
                          className="text-xs text-red-600 hover:underline"
                        >
                          Quitar fondo
                        </button>
                      )}
                      <label className="cursor-pointer rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent">
                        Subir portada superior (opcional)
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (file.size > 1_200_000) {
                              notify("Usa una imagen más liviana (máx. 1.2 MB)");
                              return;
                            }
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === "string") {
                                patchCard(selectedCard.id, { bannerUrl: reader.result });
                              }
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                      {selectedCard.bannerUrl && (
                        <button
                          type="button"
                          onClick={() => patchCard(selectedCard.id, { bannerUrl: "" })}
                          className="text-xs text-red-600 hover:underline"
                        >
                          Quitar portada
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Custom bio links */}
                  <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold">Enlaces personalizados (estilo Linktree)</p>
                        <p className="text-[11px] text-muted-foreground">
                          Agrega catálogo PDF, portafolio, reservas, tienda o cualquier botón extra.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          patchCard(selectedCard.id, {
                            customLinks: [
                              ...(selectedCard.customLinks || []),
                              { id: generateId(), title: "", url: "", section: "", highlighted: false },
                            ],
                          })
                        }
                        className="rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover shrink-0"
                      >
                        + Enlace
                      </button>
                    </div>

                    {(selectedCard.customLinks || []).length === 0 ? (
                      <p className="text-[11px] text-muted-foreground">Aún no has agregado enlaces extra.</p>
                    ) : (
                      <div className="space-y-2">
                        {(selectedCard.customLinks || []).map((lnk) => (
                          <div key={lnk.id} className="grid grid-cols-1 gap-2 rounded-lg border bg-background p-2.5 sm:grid-cols-12 sm:items-center">
                            <input
                              value={lnk.title}
                              onChange={(e) =>
                                patchCard(selectedCard.id, {
                                  customLinks: (selectedCard.customLinks || []).map((x) =>
                                    x.id === lnk.id ? { ...x, title: e.target.value } : x
                                  ),
                                })
                              }
                              placeholder="Título del botón *"
                              className="sm:col-span-3 rounded border px-2.5 py-1.5 text-xs"
                            />
                            <input
                              value={lnk.url}
                              onChange={(e) =>
                                patchCard(selectedCard.id, {
                                  customLinks: (selectedCard.customLinks || []).map((x) =>
                                    x.id === lnk.id ? { ...x, url: e.target.value } : x
                                  ),
                                })
                              }
                              placeholder="https://..."
                              className="sm:col-span-4 rounded border px-2.5 py-1.5 text-xs"
                            />
                            <input
                              value={lnk.section || ""}
                              onChange={(e) =>
                                patchCard(selectedCard.id, {
                                  customLinks: (selectedCard.customLinks || []).map((x) =>
                                    x.id === lnk.id ? { ...x, section: e.target.value } : x
                                  ),
                                })
                              }
                              placeholder="Grupo (ej: Recursos)"
                              className="sm:col-span-3 rounded border px-2.5 py-1.5 text-xs"
                            />
                            <div className="sm:col-span-2 flex items-center justify-end gap-2">
                              <label className="flex items-center gap-1 text-[10px] cursor-pointer" title="Destacar botón">
                                <input
                                  type="checkbox"
                                  checked={Boolean(lnk.highlighted)}
                                  onChange={(e) =>
                                    patchCard(selectedCard.id, {
                                      customLinks: (selectedCard.customLinks || []).map((x) =>
                                        x.id === lnk.id ? { ...x, highlighted: e.target.checked } : x
                                      ),
                                    })
                                  }
                                />
                                ★
                              </label>
                              <button
                                type="button"
                                onClick={() =>
                                  patchCard(selectedCard.id, {
                                    customLinks: (selectedCard.customLinks || []).filter((x) => x.id !== lnk.id),
                                  })
                                }
                                className="text-xs text-red-600 hover:underline"
                              >
                                Quitar
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Detailed services (title + short description + optional link) */}
                  <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold">Servicios con título y descripción</p>
                        <p className="text-[11px] text-muted-foreground">
                          Ideal para explicar brevemente qué ofreces (como en tus tarjetas profesionales).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          patchCard(selectedCard.id, {
                            serviceItems: [
                              ...(selectedCard.serviceItems || []),
                              { id: generateId(), title: "", description: "", url: "" },
                            ],
                          })
                        }
                        className="rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover shrink-0"
                      >
                        + Servicio
                      </button>
                    </div>

                    {(selectedCard.serviceItems || []).length === 0 ? (
                      <p className="text-[11px] text-muted-foreground">Aún no has agregado servicios detallados.</p>
                    ) : (
                      <div className="space-y-2">
                        {(selectedCard.serviceItems || []).map((srv) => (
                          <div key={srv.id} className="space-y-2 rounded-lg border bg-background p-3">
                            <div className="flex items-center gap-2">
                              <input
                                value={srv.title}
                                onChange={(e) =>
                                  patchCard(selectedCard.id, {
                                    serviceItems: (selectedCard.serviceItems || []).map((x) =>
                                      x.id === srv.id ? { ...x, title: e.target.value } : x
                                    ),
                                  })
                                }
                                placeholder="Título del servicio *"
                                className="flex-1 rounded border px-2.5 py-1.5 text-xs font-medium"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  patchCard(selectedCard.id, {
                                    serviceItems: (selectedCard.serviceItems || []).filter((x) => x.id !== srv.id),
                                  })
                                }
                                className="text-xs text-red-600 hover:underline shrink-0"
                              >
                                Quitar
                              </button>
                            </div>
                            <input
                              value={srv.description || ""}
                              onChange={(e) =>
                                patchCard(selectedCard.id, {
                                  serviceItems: (selectedCard.serviceItems || []).map((x) =>
                                    x.id === srv.id ? { ...x, description: e.target.value } : x
                                  ),
                                })
                              }
                              placeholder="Pequeña descripción (ej: Implementación completa en 7 días)"
                              className="w-full rounded border px-2.5 py-1.5 text-xs"
                            />
                            <input
                              value={srv.url || ""}
                              onChange={(e) =>
                                patchCard(selectedCard.id, {
                                  serviceItems: (selectedCard.serviceItems || []).map((x) =>
                                    x.id === srv.id ? { ...x, url: e.target.value } : x
                                  ),
                                })
                              }
                              placeholder="Enlace opcional (https://... o WhatsApp)"
                              className="w-full rounded border px-2.5 py-1.5 text-xs"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-center justify-between gap-4 rounded-xl border bg-muted/40 p-4 sm:flex-row">
                    <div className="space-y-1 text-center sm:text-left">
                      <p className="text-xs font-semibold">Código QR de esta tarjeta</p>
                      <p className="break-all text-[11px] text-muted-foreground">
                        {buildCardUrl(selectedCard.slug, origin)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Descárgalo en PNG, SVG o PDF listo para imprimir o mostrar en tu celular.
                      </p>
                    </div>
                    <QrCodeView
                      value={buildCardUrl(selectedCard.slug, origin)}
                      label={selectedCard.name}
                      fgColor={selectedCard.primaryColor}
                      logoUrl={selectedCard.logoUrl}
                      size={128}
                      showActions
                    />
                  </div>
                </div>
              ) : (
                <div className="flex h-64 items-center justify-center rounded-xl border border-dashed bg-card text-sm text-muted-foreground">
                  Selecciona una tarjeta de la lista para editarla o ver su código QR.
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: DYNAMIC QR CODES */}
        {tab === "qrs" && (
          <div className="space-y-4">
            {showNewQr && (
              <div className="rounded-xl border bg-card p-4 md:p-5 space-y-3">
                <h2 className="text-sm font-bold">
                  {editingQrId ? "Editar destino del QR dinámico" : "Crear código QR dinámico"}
                </h2>
                <p className="text-xs text-muted-foreground">
                  El código impreso apunta a un enlace corto de tu CRM. Puedes cambiar el destino
                  cuando quieras sin volver a imprimir.
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium">Nombre *</label>
                    <input
                      value={qrForm.label}
                      onChange={(e) => setQrForm({ ...qrForm, label: e.target.value })}
                      placeholder="Ej: QR Stand Feria 2026"
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  {!editingQrId && (
                    <div>
                      <label className="mb-1 block text-xs font-medium">Identificador (opcional)</label>
                      <input
                        value={qrForm.code}
                        onChange={(e) => setQrForm({ ...qrForm, code: slugify(e.target.value) })}
                        placeholder="stand-feria-2026"
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-xs font-medium">Tipo de destino</label>
                    <select
                      value={qrForm.type}
                      onChange={(e) => setQrForm({ ...qrForm, type: e.target.value as QrTargetType })}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    >
                      <option value="card">Tarjeta digital</option>
                      <option value="url">Página web / Landing</option>
                      <option value="whatsapp">WhatsApp directo</option>
                      <option value="event">Evento / campaña</option>
                    </select>
                  </div>

                  {qrForm.type === "card" ? (
                    <div>
                      <label className="mb-1 block text-xs font-medium">Tarjeta destino</label>
                      <select
                        value={qrForm.targetId}
                        onChange={(e) => setQrForm({ ...qrForm, targetId: e.target.value })}
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      >
                        {cards.map((c) => (
                          <option key={c.id} value={c.slug}>
                            {c.name} (/c/{c.slug})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : qrForm.type === "whatsapp" ? (
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium">
                        Número de WhatsApp
                      </label>
                      <PhoneCodeInput
                        value={qrForm.destinationUrl}
                        onChange={(val) => setQrForm({ ...qrForm, destinationUrl: val })}
                        placeholder="300 000 0000"
                        digitsOnly
                      />
                    </div>
                  ) : (
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium">URL de destino</label>
                      <input
                        value={qrForm.destinationUrl}
                        onChange={(e) => setQrForm({ ...qrForm, destinationUrl: e.target.value })}
                        placeholder="https://tuempresa.com"
                        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-medium">Campaña (UTM)</label>
                    <input
                      value={qrForm.utmCampaign}
                      onChange={(e) => setQrForm({ ...qrForm, utmCampaign: e.target.value })}
                      placeholder="feria_medellin"
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Color del QR (cuadros)</label>
                    <div className="mb-1.5 flex flex-wrap gap-1.5">
                      {QR_PRESET_FG_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setQrForm({ ...qrForm, fgColor: c })}
                          className={`h-6 w-6 rounded-full border-2 ${
                            qrForm.fgColor.toLowerCase() === c
                              ? "scale-110 border-foreground"
                              : "border-transparent"
                          }`}
                          style={{ backgroundColor: c }}
                          title={c}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={qrForm.fgColor}
                        onChange={(e) => setQrForm({ ...qrForm, fgColor: e.target.value })}
                        className="h-9 w-12 rounded border"
                      />
                      <input
                        value={qrForm.fgColor}
                        onChange={(e) => setQrForm({ ...qrForm, fgColor: e.target.value })}
                        className="flex-1 rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Color de fondo del QR</label>
                    <div className="mb-1.5 flex flex-wrap gap-1.5">
                      {QR_PRESET_BG_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setQrForm({ ...qrForm, bgColor: c })}
                          className={`h-6 w-6 rounded-full border-2 ${
                            qrForm.bgColor.toLowerCase() === c
                              ? "scale-110 border-foreground"
                              : "border-slate-300"
                          }`}
                          style={{ backgroundColor: c }}
                          title={c}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={qrForm.bgColor}
                        onChange={(e) => setQrForm({ ...qrForm, bgColor: e.target.value })}
                        className="h-9 w-12 rounded border"
                      />
                      <input
                        value={qrForm.bgColor}
                        onChange={(e) => setQrForm({ ...qrForm, bgColor: e.target.value })}
                        className="flex-1 rounded-md border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3 rounded-lg border bg-muted/30 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold">
                          Imagen o logo en el centro del QR (opcional)
                        </label>
                        <p className="text-[11px] text-muted-foreground">
                          Tamaño recomendado: <strong>300 × 300 px</strong> (cuadrada 1:1, PNG transparente o blanco).
                          Al subir un logo, el QR usa corrección alta automática para seguir siendo escaneable.
                        </p>
                        <div className="flex items-center gap-2 pt-1">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium hover:bg-muted">
                            <ImagePlus className="h-3.5 w-3.5" /> Subir imagen
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleQrLogoUpload(file);
                                e.target.value = "";
                              }}
                            />
                          </label>
                          {qrForm.logoUrl && (
                            <button
                              type="button"
                              onClick={() => setQrForm({ ...qrForm, logoUrl: "" })}
                              className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50"
                            >
                              <X className="h-3 w-3" /> Quitar
                            </button>
                          )}
                        </div>
                      </div>
                      <QrCodeView
                        value={
                          qrForm.type === "card" && qrForm.targetId
                            ? buildCardUrl(qrForm.targetId, origin)
                            : qrForm.destinationUrl || buildCardUrl(cards[0]?.slug || "localrank", origin)
                        }
                        label={qrForm.label || "Vista previa"}
                        fgColor={qrForm.fgColor}
                        bgColor={qrForm.bgColor}
                        logoUrl={qrForm.logoUrl || undefined}
                        size={112}
                      />
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={saveQrForm}
                    className="inline-flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
                  >
                    <Check className="h-3.5 w-3.5" /> Guardar QR
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewQr(false);
                      setEditingQrId(null);
                    }}
                    className="rounded-md border px-4 py-2 text-xs font-medium hover:bg-muted"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {qrs.map((qr) => {
                const redirectUrl = buildQrRedirectUrl(qr.code, origin);
                return (
                  <div key={qr.id} className="rounded-xl border bg-card p-4 space-y-3">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                      <QrCodeView
                        value={redirectUrl}
                        label={qr.label}
                        fgColor={qr.fgColor}
                        bgColor={qr.bgColor}
                        logoUrl={qr.logoUrl}
                        size={128}
                        showActions
                      />
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-bold">{qr.label}</h3>
                            <p className="break-all text-[11px] text-brand">{redirectUrl}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => deleteQr(qr.id)}
                            className="rounded p-1 text-muted-foreground hover:bg-red-50 hover:text-red-600"
                            title="Eliminar QR"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <p className="break-all text-xs text-muted-foreground">
                          <span className="font-semibold text-foreground">Destino:</span>{" "}
                          {qr.destinationUrl}
                        </p>

                        <div className="flex flex-wrap gap-2 text-xs">
                          <span className="rounded-full bg-muted px-2.5 py-0.5 font-medium">
                            {qr.scans || 0} escaneos
                          </span>
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-medium text-emerald-800">
                            {qr.conversions || 0} leads
                          </span>
                          {qr.utmCampaign && (
                            <span className="rounded-full bg-blue-100 px-2.5 py-0.5 font-medium text-blue-800">
                              {qr.utmCampaign}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => copyText(redirectUrl, "Enlace QR")}
                            className="inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                          >
                            <Copy className="h-3 w-3" /> Copiar enlace
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditQrForm(qr)}
                            className="rounded border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                          >
                            Cambiar destino
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: NFC CARDS */}
        {tab === "nfc" && (
          <div className="space-y-4">
            <div className="rounded-xl border border-brand/25 bg-brand/5 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <Smartphone className="h-4 w-4 text-brand" /> Cómo grabar tu tarjeta física NFC (15 segundos)
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setNfcForm({
                      label: "",
                      code: "",
                      cardSlug: cards[0]?.slug || "localrank",
                      notes: "",
                    });
                    setShowNewNfc((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
                >
                  <Plus className="h-3.5 w-3.5" /> Nuevo enlace NFC
                </button>
              </div>
              <ol className="list-decimal pl-5 space-y-1 text-xs text-muted-foreground">
                <li>Crea un enlace NFC aquí abajo y pulsa <strong>Copiar enlace</strong>.</li>
                <li>Abre la app gratuita <strong>NFC Tools</strong> en tu celular Android.</li>
                <li>Toca <strong>Escribir → Añadir un registro → URL / URI</strong> y pega el enlace.</li>
                <li>Pulsa <strong>Escribir</strong> y acerca tu tarjeta o sticker NFC (chip NTAG213 o NTAG215).</li>
              </ol>
              <p className="text-[11px] text-muted-foreground">
                Si pierdes la tarjeta física, solo desactívala aquí y el enlace dejará de abrirse de inmediato.
              </p>
            </div>

            {showNewNfc && (
              <div className="rounded-xl border bg-card p-4 space-y-3">
                <h3 className="text-sm font-bold">Registrar tarjeta o sticker NFC</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium">Nombre *</label>
                    <input
                      value={nfcForm.label}
                      onChange={(e) => setNfcForm({ ...nfcForm, label: e.target.value })}
                      placeholder="Ej: Tarjeta NFC Camilo"
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Tarjeta digital destino</label>
                    <select
                      value={nfcForm.cardSlug}
                      onChange={(e) => setNfcForm({ ...nfcForm, cardSlug: e.target.value })}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    >
                      {cards.map((c) => (
                        <option key={c.id} value={c.slug}>
                          {c.name} (/c/{c.slug})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Identificador corto (opcional)</label>
                    <input
                      value={nfcForm.code}
                      onChange={(e) => setNfcForm({ ...nfcForm, code: slugify(e.target.value) })}
                      placeholder="nfc-camilo"
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={createNfcCard}
                    className="inline-flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
                  >
                    <Check className="h-3.5 w-3.5" /> Guardar NFC
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewNfc(false)}
                    className="rounded-md border px-4 py-2 text-xs font-medium hover:bg-muted"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {nfcCards.length === 0 ? (
              <div className="rounded-xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
                Aún no tienes tarjetas NFC creadas. Pulsa «Nuevo enlace NFC» para generar tu primer enlace único.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {nfcCards.map((nfc) => {
                  const nfcUrl = buildNfcRedirectUrl(nfc.code, origin);
                  return (
                    <div key={nfc.id} className="rounded-xl border bg-card p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-sm font-bold">{nfc.label}</h3>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                nfc.active
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {nfc.active ? "Activa" : "Pausada"}
                            </span>
                          </div>
                          <p className="mt-1 break-all text-[11px] text-brand">{nfcUrl}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteNfcCard(nfc.id)}
                          className="rounded p-1 text-muted-foreground hover:bg-red-50 hover:text-red-600"
                          title="Eliminar NFC"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className="rounded-full bg-muted px-2.5 py-0.5 font-medium">
                          {nfc.taps || 0} toques NFC
                        </span>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-medium text-emerald-800">
                          {nfc.conversions || 0} leads
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => copyText(nfcUrl, "Enlace NFC")}
                          className="inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                        >
                          <Copy className="h-3 w-3" /> Copiar enlace
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleNfcActive(nfc.id)}
                          className="rounded border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                        >
                          {nfc.active ? "Pausar" : "Activar"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: EVENTS & ROI */}
        {tab === "events" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Agrupa códigos QR y prospectos por feria o evento para medir costo por lead y retorno (ROI).
              </p>
              <button
                type="button"
                onClick={openNewEventForm}
                className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
              >
                <Plus className="h-3.5 w-3.5" /> Nuevo evento / feria
              </button>
            </div>

            {showEventForm && (
              <div className="rounded-xl border bg-card p-4 space-y-3">
                <h3 className="text-sm font-bold">
                  {editingEventId ? "Editar evento" : "Registrar evento o feria"}
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium">Nombre del evento *</label>
                    <input
                      value={eventForm.name}
                      onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })}
                      placeholder="Ej: Feria Empresarial Medellín"
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Fecha</label>
                    <input
                      type="date"
                      value={eventForm.date}
                      onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Ubicación</label>
                    <input
                      value={eventForm.location}
                      onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
                      placeholder="Plaza Mayor / Online"
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Etiqueta campaña (UTM)</label>
                    <input
                      value={eventForm.campaign}
                      onChange={(e) => setEventForm({ ...eventForm, campaign: slugify(e.target.value) })}
                      placeholder="feria_medellin_2026"
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Estado</label>
                    <select
                      value={eventForm.status}
                      onChange={(e) => setEventForm({ ...eventForm, status: e.target.value as EventStatus })}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    >
                      <option value="planificado">Planificado</option>
                      <option value="activo">Activo</option>
                      <option value="finalizado">Finalizado</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Inversión / Costo ($)</label>
                    <input
                      type="number"
                      min={0}
                      value={eventForm.budget}
                      onChange={(e) => setEventForm({ ...eventForm, budget: e.target.value })}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Ventas generadas ($)</label>
                    <input
                      type="number"
                      min={0}
                      value={eventForm.revenue}
                      onChange={(e) => setEventForm({ ...eventForm, revenue: e.target.value })}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Clientes cerrados</label>
                    <input
                      type="number"
                      min={0}
                      value={eventForm.salesCount}
                      onChange={(e) => setEventForm({ ...eventForm, salesCount: e.target.value })}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={saveEventForm}
                    className="inline-flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
                  >
                    <Check className="h-3.5 w-3.5" /> Guardar evento
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowEventForm(false);
                      setEditingEventId(null);
                    }}
                    className="rounded-md border px-4 py-2 text-xs font-medium hover:bg-muted"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {events.length === 0 ? (
              <div className="rounded-xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
                Aún no tienes eventos o ferias registradas. Crea el primero para generar su QR y medir el ROI real.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {events.map((ev) => {
                  const evQrs = qrs.filter(
                    (q) => q.utmCampaign && q.utmCampaign.toLowerCase() === ev.campaign.toLowerCase()
                  );
                  const qrCodeSet = new Set(evQrs.map((q) => q.code));
                  const evScans = evQrs.reduce((s, q) => s + (q.scans || 0), 0);
                  const evLeads = captures.filter(
                    (c) => c.eventId === ev.id || (c.qrCode && qrCodeSet.has(c.qrCode))
                  ).length;
                  const cpl = evLeads > 0 && ev.budget > 0 ? ev.budget / evLeads : null;
                  const roi = ev.budget > 0 ? ((ev.revenue - ev.budget) / ev.budget) * 100 : null;

                  return (
                    <div key={ev.id} className="rounded-xl border bg-card p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-sm font-bold">{ev.name}</h3>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                                ev.status === "activo"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : ev.status === "finalizado"
                                    ? "bg-muted text-muted-foreground"
                                    : "bg-blue-100 text-blue-800"
                              }`}
                            >
                              {ev.status}
                            </span>
                          </div>
                          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" /> {ev.date}
                            </span>
                            {ev.location && <span>· {ev.location}</span>}
                            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">
                              {ev.campaign}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteEvent(ev.id)}
                          className="rounded p-1 text-muted-foreground hover:bg-red-50 hover:text-red-600"
                          title="Eliminar evento"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                        <div className="rounded-lg bg-muted/40 p-2">
                          <p className="text-[10px] text-muted-foreground">Escaneos QR</p>
                          <p className="font-bold">{evScans}</p>
                        </div>
                        <div className="rounded-lg bg-muted/40 p-2">
                          <p className="text-[10px] text-muted-foreground">Leads</p>
                          <p className="font-bold">{evLeads}</p>
                        </div>
                        <div className="rounded-lg bg-muted/40 p-2">
                          <p className="text-[10px] text-muted-foreground">Costo / Lead</p>
                          <p className="font-bold">
                            {cpl !== null ? `$${Math.round(cpl).toLocaleString("es-CO")}` : "—"}
                          </p>
                        </div>
                        <div className="rounded-lg bg-muted/40 p-2">
                          <p className="text-[10px] text-muted-foreground">ROI</p>
                          <p
                            className={`font-bold ${
                              roi === null
                                ? "text-foreground"
                                : roi >= 0
                                  ? "text-emerald-700"
                                  : "text-red-700"
                            }`}
                          >
                            {roi !== null ? `${roi >= 0 ? "+" : ""}${Math.round(roi)}%` : "—"}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                        <span>Inversión: <strong>${ev.budget.toLocaleString("es-CO")}</strong></span>
                        <span>Ventas: <strong>${ev.revenue.toLocaleString("es-CO")}</strong></span>
                        <span>Cierres: <strong>{ev.salesCount}</strong></span>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => createQrForEvent(ev)}
                          className="inline-flex items-center gap-1 rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
                        >
                          <QrCode className="h-3.5 w-3.5" /> Crear QR del evento
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditEventForm(ev)}
                          className="rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-muted"
                        >
                          Editar / Ventas
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: CAPTURED LEADS */}
        {tab === "captures" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Cada registro se guarda automáticamente en Contactos y en la primera etapa del Pipeline.
              </p>
              <div className="flex gap-2">
                <Link
                  href="/preview/contacts"
                  className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted"
                >
                  <Users className="h-3.5 w-3.5" /> Ver Contactos
                </Link>
                <Link
                  href="/preview/pipeline"
                  className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted"
                >
                  Ver Pipeline
                </Link>
              </div>
            </div>

            {captures.length === 0 ? (
              <div className="rounded-xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
                Aún no hay contactos captados desde tarjetas o códigos QR. Abre tu tarjeta pública,
                llena el formulario de prueba y aparecerá aquí al instante.
              </div>
            ) : (
              <div className="space-y-2">
                {captures.map((cap) => (
                  <div key={cap.id} className="rounded-xl border bg-card p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold">{cap.name}</h3>
                          <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-brand">
                            {cap.source}
                          </span>
                          {cap.consentGiven && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              <ShieldCheck className="h-3 w-3" /> Ley 1581 OK
                            </span>
                          )}
                          {cap.isDuplicate && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Actualizó existente
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {[cap.company, cap.phone, cap.email, cap.website].filter(Boolean).join(" · ")}
                        </p>
                        {cap.interest && (
                          <p className="mt-1 text-xs text-foreground">Interés: {cap.interest}</p>
                        )}
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(cap.createdAt).toLocaleString("es-CO")}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {toast && (
        <div className="fixed bottom-24 right-4 z-50 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg md:bottom-6">
          {toast}
        </div>
      )}

      <QrScannerModal
        open={showQrScanner}
        onClose={() => setShowQrScanner(false)}
        onSaved={(name) => {
          setCaptures(loadNetworkingCaptures());
          notify(`"${name}" guardado desde código QR`);
        }}
      />

      {previewCardId && (() => {
        const cardToPreview = cards.find((c) => c.id === previewCardId);
        return cardToPreview ? (
          <DigitalCardPreviewModal
            card={cardToPreview}
            onClose={() => setPreviewCardId(null)}
          />
        ) : null;
      })()}

      {shareCardId && (() => {
        const cardToShare = cards.find((c) => c.id === shareCardId);
        return cardToShare ? (
          <ShareCardModal
            card={cardToShare}
            publicUrl={buildCardUrl(cardToShare.slug, origin)}
            onClose={() => setShareCardId(null)}
          />
        ) : null;
      })()}

      <UnifiedScannerModal
        open={showUnifiedScanner}
        onClose={() => setShowUnifiedScanner(false)}
        onSaved={(name) => {
          setCaptures(loadNetworkingCaptures());
          notify(`"${name}" guardado en Contactos, Pipeline y Tareas`);
        }}
      />
    </div>
  );
}
