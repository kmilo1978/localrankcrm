"use client";
import { useState, useEffect, useMemo } from "react";
import {
  CheckSquare,
  ClipboardCopy,
  Download,
  FileText,
  FolderPlus,
  ImagePlus,
  Plus,
  Printer,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { generateId, loadFromStorage, saveToStorage } from "@/lib/local-storage";
import { crmAI, isAiConfigured, isAnyAiConfigured } from "@/lib/ai-client";
import { exportToJSON } from "@/lib/email-tools";

type QuoteSection = { id: string; title: string; content: string };

type BillingType = "fixed" | "hourly";

type ServiceItem = {
  id: string;
  name: string;
  billingType: BillingType;
  unitPrice: number;
  defaultQty: number;
};

type SelectedService = {
  serviceId: string;
  qty: number;
};

type QuoterSettings = {
  logoUrl: string;
  footerText: string;
  currency: "COP" | "USD" | "EUR";
  services: ServiceItem[];
};

const DEFAULT_SETTINGS: QuoterSettings = {
  logoUrl: "",
  footerText: "Gracias por confiar en nosotros · Cotización válida por 15 días.",
  currency: "COP",
  services: [
    { id: "srv_web", name: "Sitio web profesional", billingType: "fixed", unitPrice: 1800000, defaultQty: 1 },
    { id: "srv_seo", name: "Optimización SEO local", billingType: "fixed", unitPrice: 900000, defaultQty: 1 },
    { id: "srv_consult", name: "Consultoría estratégica", billingType: "hourly", unitPrice: 150000, defaultQty: 4 },
    { id: "srv_ads", name: "Gestión de campañas (Ads)", billingType: "fixed", unitPrice: 1200000, defaultQty: 1 },
  ],
};

function formatMoney(amount: number, currency: QuoterSettings["currency"]) {
  try {
    return new Intl.NumberFormat(currency === "COP" ? "es-CO" : "en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "COP" ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

export default function AiQuoterPage() {
  const pathname = usePathname();
  const proposalsHref = pathname.startsWith("/preview") ? "/preview/proposals" : "/proposals";

  const [settings, setSettings] = useState<QuoterSettings>(DEFAULT_SETTINGS);
  const [showSettings, setShowSettings] = useState(false);

  const [clientName, setClientName] = useState("");
  const [projectDesc, setProjectDesc] = useState("");
  const [budget, setBudget] = useState("");
  const [timeline, setTimeline] = useState("");
  const [discountPct, setDiscountPct] = useState<number>(0);

  const [selectedServices, setSelectedServices] = useState<SelectedService[]>([]);
  const [newService, setNewService] = useState<{ name: string; billingType: BillingType; unitPrice: string; defaultQty: string }>({
    name: "",
    billingType: "fixed",
    unitPrice: "",
    defaultQty: "1",
  });

  const [sections, setSections] = useState<QuoteSection[]>([]);
  const [generating, setGenerating] = useState(false);
  const [savedProposalId, setSavedProposalId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [aiReady, setAiReady] = useState(false);

  useEffect(() => {
    const saved = loadFromStorage<Partial<QuoterSettings>>("quoter_settings", {});
    setSettings({
      logoUrl: saved.logoUrl ?? DEFAULT_SETTINGS.logoUrl,
      footerText: saved.footerText ?? DEFAULT_SETTINGS.footerText,
      currency: saved.currency ?? DEFAULT_SETTINGS.currency,
      services: Array.isArray(saved.services) && saved.services.length > 0 ? saved.services : DEFAULT_SETTINGS.services,
    });
    setAiReady(isAiConfigured());
    void isAnyAiConfigured().then((ok) => setAiReady(ok));
  }, []);

  function updateSettings(next: QuoterSettings) {
    setSettings(next);
    saveToStorage("quoter_settings", next);
  }

  function notify(m: string) {
    setToast(m);
    setTimeout(() => setToast(""), 2800);
  }

  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      notify("Usa una imagen más liviana (máx. 1.2 MB)");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) return;
      updateSettings({ ...settings, logoUrl: result });
      notify("Logo guardado para todas tus cotizaciones");
    };
    reader.readAsDataURL(file);
  }

  function addService() {
    const name = newService.name.trim();
    const unitPrice = Number(newService.unitPrice);
    const defaultQty = Math.max(1, Number(newService.defaultQty) || 1);
    if (!name || !Number.isFinite(unitPrice) || unitPrice < 0) return;
    const item: ServiceItem = {
      id: generateId(),
      name,
      billingType: newService.billingType,
      unitPrice,
      defaultQty,
    };
    updateSettings({ ...settings, services: [...settings.services, item] });
    setNewService({ name: "", billingType: "fixed", unitPrice: "", defaultQty: "1" });
    notify("Servicio agregado al catálogo");
  }

  function removeService(id: string) {
    updateSettings({ ...settings, services: settings.services.filter((s) => s.id !== id) });
    setSelectedServices((prev) => prev.filter((s) => s.serviceId !== id));
  }

  function toggleService(service: ServiceItem) {
    setSelectedServices((prev) => {
      const exists = prev.find((s) => s.serviceId === service.id);
      if (exists) return prev.filter((s) => s.serviceId !== service.id);
      return [...prev, { serviceId: service.id, qty: service.defaultQty || 1 }];
    });
  }

  function updateServiceQty(serviceId: string, qty: number) {
    const safeQty = Math.max(0.5, Number.isFinite(qty) ? qty : 1);
    setSelectedServices((prev) =>
      prev.map((s) => (s.serviceId === serviceId ? { ...s, qty: safeQty } : s))
    );
  }

  const chosenLines = useMemo(() => {
    return selectedServices
      .map((sel) => {
        const srv = settings.services.find((s) => s.id === sel.serviceId);
        if (!srv) return null;
        return {
          ...srv,
          qty: sel.qty,
          lineTotal: srv.unitPrice * sel.qty,
        };
      })
      .filter((x): x is ServiceItem & { qty: number; lineTotal: number } => Boolean(x));
  }, [selectedServices, settings.services]);

  const subtotal = useMemo(() => chosenLines.reduce((acc, l) => acc + l.lineTotal, 0), [chosenLines]);
  const safeDiscount = Math.min(100, Math.max(0, Number(discountPct) || 0));
  const discountAmount = (subtotal * safeDiscount) / 100;
  const totalAmount = subtotal - discountAmount;

  const totalLabel =
    chosenLines.length > 0
      ? formatMoney(totalAmount, settings.currency)
      : budget.trim() || "Por definir";

  function buildBreakdownText() {
    if (chosenLines.length === 0) return "";
    const lines = chosenLines.map((l) => {
      const unitLabel = l.billingType === "hourly" ? `${l.qty} h × ${formatMoney(l.unitPrice, settings.currency)}/h` : `${l.qty} × ${formatMoney(l.unitPrice, settings.currency)}`;
      return `• ${l.name} (${unitLabel}) = ${formatMoney(l.lineTotal, settings.currency)}`;
    });
    lines.push("");
    lines.push(`Subtotal: ${formatMoney(subtotal, settings.currency)}`);
    if (safeDiscount > 0) {
      lines.push(`Descuento (${safeDiscount}%): -${formatMoney(discountAmount, settings.currency)}`);
    }
    lines.push(`TOTAL: ${formatMoney(totalAmount, settings.currency)}`);
    return lines.join("\n");
  }

  async function generateQuote() {
    if (!clientName.trim() || (!projectDesc.trim() && chosenLines.length === 0)) return;
    setGenerating(true);
    setSavedProposalId(null);

    const breakdownText = buildBreakdownText();

    if (aiReady || isAiConfigured()) {
      const servicesBlock =
        chosenLines.length > 0
          ? `\nServicios seleccionados (USA ESTOS PRECIOS EXACTOS, no los cambies ni inventes otros):\n${breakdownText}\n`
          : "";

      const result = await crmAI(`Genera una propuesta comercial profesional en español para:
Cliente: ${clientName.trim()}
Proyecto / necesidad: ${projectDesc.trim() || "Servicios seleccionados abajo"}
Presupuesto / total: ${totalLabel}
Timeline: ${timeline.trim() || "Por definir"}
${servicesBlock}
Estructura la propuesta con secciones claras usando títulos iniciando con "## ":
## Resumen Ejecutivo
## Alcance del Proyecto
## Metodología y Entregables
## Inversión
## Timeline
## Garantía y Soporte
Sé claro, directo y profesional.`);

      const generatedSections = result
        .split(/\n(?=#{1,3}\s|[A-Z][a-záéíóú]+:|\d+\.)/)
        .filter((s) => s.trim())
        .map((s) => ({
          id: generateId(),
          title: s.split("\n")[0]?.replace(/^#+\s*/, "").trim() || "Sección",
          content: s.split("\n").slice(1).join("\n").trim() || s,
        }));

      const finalSections =
        generatedSections.length > 0
          ? generatedSections
          : [{ id: generateId(), title: "Propuesta", content: result }];

      if (chosenLines.length > 0) {
        const hasInvestment = finalSections.some((s) => /inversi[oó]n|presupuesto|precio|costo/i.test(s.title));
        if (!hasInvestment) {
          finalSections.push({
            id: generateId(),
            title: "Inversión y Desglose",
            content: breakdownText,
          });
        }
      }

      setSections(finalSections);
    } else {
      const investmentContent =
        chosenLines.length > 0
          ? `${breakdownText}\n\nForma de pago:\n• 50% al inicio del proyecto\n• 50% contra entrega final`
          : `Inversión total: ${totalLabel}\n\nForma de pago:\n• 50% al inicio del proyecto\n• 50% contra entrega final`;

      setSections([
        {
          id: generateId(),
          title: "Resumen Ejecutivo",
          content: `Propuesta comercial preparada para ${clientName.trim()}.\n\n${projectDesc.trim() || "Solución diseñada a medida según los servicios seleccionados."}\n\nA continuación detallamos el alcance, tiempos e inversión.`,
        },
        {
          id: generateId(),
          title: "Alcance del Proyecto",
          content:
            chosenLines.length > 0
              ? chosenLines.map((l) => `• ${l.name} (${l.billingType === "hourly" ? `${l.qty} horas` : `cantidad: ${l.qty}`})`).join("\n")
              : `• Análisis y diagnóstico inicial\n• Implementación y configuración\n• Capacitación y entrega final`,
        },
        {
          id: generateId(),
          title: "Metodología y Entregables",
          content: `1. Inicio y levantamiento de información\n2. Ejecución de los servicios acordados\n3. Revisión de avances contigo\n4. Entrega final y ajustes`,
        },
        {
          id: generateId(),
          title: "Inversión",
          content: investmentContent,
        },
        {
          id: generateId(),
          title: "Timeline",
          content: `Duración estimada: ${timeline.trim() || "A convenir"}\nFecha de inicio: A confirmar tras aprobación.`,
        },
        {
          id: generateId(),
          title: "Garantía y Soporte",
          content: `• 30 días de soporte posterior a la entrega\n• Canal directo de comunicación (WhatsApp / Email)`,
        },
      ]);
    }
    setGenerating(false);
  }

  function saveToProposals() {
    if (sections.length === 0 || !clientName.trim()) return;
    const id = savedProposalId || generateId();
    const proposal = {
      id,
      title: `Propuesta — ${clientName.trim()}`,
      client: clientName.trim(),
      status: "draft" as const,
      sections: sections.map((s) => ({
        id: s.id,
        title: s.title,
        content: s.content,
        media: [],
      })),
      total: totalLabel,
      createdAt: new Date().toISOString().split("T")[0]!,
      logoUrl: settings.logoUrl,
      bannerUrl: "",
      signatureUrl: "",
      signatureName: "",
      footerText: settings.footerText,
      sentVia: "",
      utm: { source: "ai-quoter", medium: "crm", campaign: "" },
      password: "",
      locked: false,
      views: 0,
      lastViewedAt: "",
      linkEnabled: true,
    };
    const existing = loadFromStorage<Array<typeof proposal>>("proposals", []);
    const next = existing.some((p) => p.id === id)
      ? existing.map((p) => (p.id === id ? proposal : p))
      : [proposal, ...existing];
    saveToStorage("proposals", next);
    setSavedProposalId(id);
    notify("Propuesta guardada con tu logo, pie y precios en Propuestas");
  }

  function printPdf() {
    window.print();
  }

  function copyAll() {
    const breakdown = chosenLines.length > 0 ? `\n\nDESGLOSE:\n${buildBreakdownText()}` : "";
    const footer = settings.footerText ? `\n\n---\n${settings.footerText}` : "";
    const text = `PROPUESTA COMERCIAL — ${clientName}\nTOTAL: ${totalLabel}\n${"=".repeat(40)}\n\n${sections.map((s) => `## ${s.title}\n\n${s.content}`).join("\n\n---\n\n")}${breakdown}${footer}`;
    navigator.clipboard.writeText(text);
    notify("Propuesta copiada al portapapeles");
  }

  function exportQuote() {
    exportToJSON(
      {
        cliente: clientName,
        proyecto: projectDesc,
        moneda: settings.currency,
        servicios: chosenLines,
        descuentoPorcentaje: safeDiscount,
        total: totalLabel,
        timeline,
        pieDePagina: settings.footerText,
        secciones: sections,
        generadaEl: new Date().toISOString(),
      },
      `propuesta-${clientName.toLowerCase().replace(/\s+/g, "-")}`
    );
    notify("Propuesta exportada como JSON");
  }

  function updateSection(id: string, field: "title" | "content", value: string) {
    setSections((prev) => prev.map((s) => (s.id === id ? { ...s, [field]: value } : s)));
  }

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-4xl">
        {/* Header */}
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3 print:hidden">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <FileText className="h-6 w-6 text-brand" />
              Cotizador de Propuestas IA
            </h1>
            <p className="text-sm text-muted-foreground">
              Elige tus servicios/horas, sube tu logo y pie de página una sola vez, y deja que la IA organice toda la propuesta.
            </p>
          </div>
          <button
            onClick={() => setShowSettings((v) => !v)}
            className="flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium hover:bg-gray-50"
          >
            <Settings2 className="h-4 w-4 text-brand" />
            {showSettings ? "Ocultar marca y catálogo" : "Logo, pie y servicios"}
          </button>
        </div>

        {/* Brand & Services Catalog Config */}
        {showSettings && (
          <div className="mb-6 rounded-xl border bg-white p-5 space-y-5 shadow-sm print:hidden">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Configuración reutilizable (se guarda y sincroniza)</h2>
              <button onClick={() => setShowSettings(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Logo */}
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1.5">Logo de tu empresa (recomendado 400×160 px)</label>
                <div className="flex items-center gap-3">
                  {settings.logoUrl ? (
                    <div className="relative flex h-14 w-32 items-center justify-center rounded-md border bg-gray-50 p-1">
                      <img src={settings.logoUrl} alt="Logo" className="max-h-full max-w-full object-contain" />
                      <button
                        onClick={() => updateSettings({ ...settings, logoUrl: "" })}
                        className="absolute -right-2 -top-2 rounded-full bg-red-600 p-0.5 text-white hover:bg-red-700"
                        title="Quitar logo"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex h-14 w-32 items-center justify-center rounded-md border border-dashed text-[10px] text-muted-foreground">
                      Sin logo
                    </div>
                  )}
                  <label className="cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-gray-50 flex items-center gap-1.5">
                    <ImagePlus className="h-3.5 w-3.5 text-brand" />
                    Subir imagen
                    <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                  </label>
                </div>
              </div>

              {/* Currency */}
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1.5">Moneda principal</label>
                <select
                  value={settings.currency}
                  onChange={(e) => updateSettings({ ...settings, currency: e.target.value as QuoterSettings["currency"] })}
                  className="w-full rounded-md border px-3 py-2 text-sm focus:border-brand focus:outline-none"
                >
                  <option value="COP">Pesos colombianos (COP)</option>
                  <option value="USD">Dólares (USD)</option>
                  <option value="EUR">Euros (EUR)</option>
                </select>
              </div>
            </div>

            {/* Footer */}
            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1.5">Pie de página para todas tus cotizaciones</label>
              <textarea
                value={settings.footerText}
                onChange={(e) => updateSettings({ ...settings, footerText: e.target.value })}
                rows={2}
                placeholder="Ej: LocalRank · Medellín, Colombia · WhatsApp +57 300 000 0000 · Cotización válida por 15 días"
                className="w-full rounded-md border px-3 py-2 text-xs focus:border-brand focus:outline-none"
              />
            </div>

            {/* Services Manager */}
            <div className="border-t pt-4">
              <h3 className="text-xs font-semibold mb-2">Tu lista de servicios y tarifas</h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 mb-3">
                <input
                  value={newService.name}
                  onChange={(e) => setNewService((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Nombre del servicio"
                  className="sm:col-span-5 rounded-md border px-3 py-2 text-xs focus:border-brand focus:outline-none"
                />
                <select
                  value={newService.billingType}
                  onChange={(e) => setNewService((p) => ({ ...p, billingType: e.target.value as BillingType }))}
                  className="sm:col-span-2 rounded-md border px-2 py-2 text-xs"
                >
                  <option value="fixed">Precio fijo</option>
                  <option value="hourly">Por hora</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={newService.unitPrice}
                  onChange={(e) => setNewService((p) => ({ ...p, unitPrice: e.target.value }))}
                  placeholder="Precio"
                  className="sm:col-span-2 rounded-md border px-2 py-2 text-xs focus:border-brand focus:outline-none"
                />
                <input
                  type="number"
                  min={1}
                  value={newService.defaultQty}
                  onChange={(e) => setNewService((p) => ({ ...p, defaultQty: e.target.value }))}
                  placeholder={newService.billingType === "hourly" ? "Horas" : "Cant."}
                  className="sm:col-span-1 rounded-md border px-2 py-2 text-xs focus:border-brand focus:outline-none"
                />
                <button
                  onClick={addService}
                  className="sm:col-span-2 flex items-center justify-center gap-1 rounded-md bg-brand px-3 py-2 text-xs font-medium text-white hover:bg-brand-hover"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agregar
                </button>
              </div>

              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {settings.services.map((srv) => (
                  <div key={srv.id} className="flex items-center justify-between gap-2 rounded-md border bg-gray-50 px-3 py-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <span className="font-medium">{srv.name}</span>
                      <span className="ml-2 text-muted-foreground">
                        {formatMoney(srv.unitPrice, settings.currency)}
                        {srv.billingType === "hourly" ? " / hora" : " fijo"}
                      </span>
                    </div>
                    <button
                      onClick={() => removeService(srv.id)}
                      className="text-muted-foreground hover:text-red-600"
                      title="Eliminar servicio"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Input form */}
        <div className="rounded-xl border bg-white p-5 mb-6 space-y-4 print:hidden">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Cliente *</label>
              <input
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="TechCorp Solutions"
                className="w-full rounded-md border px-3 py-2 text-sm mt-1 focus:border-brand focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">
                {chosenLines.length > 0 ? "Total calculado (según servicios)" : `Presupuesto (${settings.currency})`}
              </label>
              <input
                value={chosenLines.length > 0 ? totalLabel : budget}
                onChange={(e) => setBudget(e.target.value)}
                readOnly={chosenLines.length > 0}
                placeholder="$5,000 USD"
                className={`w-full rounded-md border px-3 py-2 text-sm mt-1 focus:border-brand focus:outline-none ${chosenLines.length > 0 ? "bg-gray-50 font-semibold text-brand" : ""}`}
              />
            </div>
          </div>

          {/* Service picker */}
          <div className="rounded-lg border bg-gray-50/70 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold">Selecciona servicios y horas para esta cotización</span>
              <button
                onClick={() => setShowSettings(true)}
                className="text-[11px] font-medium text-brand hover:underline"
              >
                + Editar catálogo / logo
              </button>
            </div>
            <div className="space-y-1.5">
              {settings.services.map((srv) => {
                const picked = selectedServices.find((s) => s.serviceId === srv.id);
                return (
                  <div
                    key={srv.id}
                    className={`flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-xs transition-colors ${picked ? "border-brand bg-white" : "bg-white/70 hover:bg-white"}`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleService(srv)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left"
                    >
                      {picked ? (
                        <CheckSquare className="h-4 w-4 shrink-0 text-brand" />
                      ) : (
                        <Square className="h-4 w-4 shrink-0 text-muted-foreground" />
                      )}
                      <span className="font-medium truncate">{srv.name}</span>
                      <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-muted-foreground shrink-0">
                        {formatMoney(srv.unitPrice, settings.currency)}
                        {srv.billingType === "hourly" ? "/h" : " fijo"}
                      </span>
                    </button>
                    {picked && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-muted-foreground">
                          {srv.billingType === "hourly" ? "Horas:" : "Cant:"}
                        </span>
                        <input
                          type="number"
                          min={0.5}
                          step={srv.billingType === "hourly" ? 0.5 : 1}
                          value={picked.qty}
                          onChange={(e) => updateServiceQty(srv.id, Number(e.target.value))}
                          className="w-16 rounded border px-1.5 py-1 text-xs text-center focus:border-brand focus:outline-none"
                        />
                        <span className="w-24 text-right font-semibold text-brand">
                          {formatMoney(srv.unitPrice * picked.qty, settings.currency)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {chosenLines.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Descuento (%):</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={discountPct}
                    onChange={(e) => setDiscountPct(Number(e.target.value))}
                    className="w-16 rounded border bg-white px-2 py-1 text-xs text-center focus:border-brand focus:outline-none"
                  />
                </div>
                <div className="text-right">
                  {safeDiscount > 0 && (
                    <span className="mr-3 text-muted-foreground line-through">
                      {formatMoney(subtotal, settings.currency)}
                    </span>
                  )}
                  <span className="text-sm font-bold text-brand">Total: {totalLabel}</span>
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground">
              Cuéntale a la IA qué necesita el cliente {chosenLines.length === 0 ? "*" : "(opcional)"}
            </label>
            <textarea
              value={projectDesc}
              onChange={(e) => setProjectDesc(e.target.value)}
              placeholder="Ej: Rediseño web para clínica odontológica con agenda por WhatsApp, tono cercano y entrega rápida..."
              rows={3}
              className="w-full rounded-md border px-3 py-2 text-sm mt-1 focus:border-brand focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[160px]">
              <label className="text-xs font-medium text-muted-foreground">Tiempo de entrega</label>
              <input
                value={timeline}
                onChange={(e) => setTimeline(e.target.value)}
                placeholder="Ej: 4 semanas"
                className="w-full rounded-md border px-3 py-2 text-sm mt-1 focus:border-brand focus:outline-none"
              />
            </div>
            <button
              onClick={generateQuote}
              disabled={!clientName.trim() || (!projectDesc.trim() && chosenLines.length === 0) || generating}
              className="rounded-md bg-purple-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-purple-700 disabled:opacity-50 flex items-center gap-2 shrink-0"
            >
              <Sparkles className={`h-4 w-4 ${generating ? "animate-spin" : ""}`} />
              {generating ? "Organizando propuesta..." : "Organizar propuesta con IA"}
            </button>
          </div>
          {!aiReady && (
            <p className="text-[11px] text-amber-800">
              Sin clave de IA configurada: se armará la propuesta con plantilla local usando tus servicios y precios exactos.
            </p>
          )}
        </div>

        {/* Generated proposal preview / print area */}
        {sections.length > 0 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
              <h3 className="text-sm font-semibold">Vista previa para {clientName}</h3>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={saveToProposals}
                  className="flex items-center gap-1 rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  {savedProposalId ? "Actualizar en Propuestas" : "Guardar en Propuestas"}
                </button>
                {savedProposalId && (
                  <Link
                    href={proposalsHref}
                    className="flex items-center gap-1 rounded-md border border-brand px-3 py-1.5 text-xs font-medium text-brand hover:bg-brand/5"
                  >
                    Ver en Propuestas →
                  </Link>
                )}
                <button
                  onClick={printPdf}
                  className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-gray-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir / PDF
                </button>
                <button
                  onClick={copyAll}
                  className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-gray-50"
                >
                  <ClipboardCopy className="h-3.5 w-3.5" />
                  Copiar todo
                </button>
                <button
                  onClick={exportQuote}
                  className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-gray-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar JSON
                </button>
              </div>
            </div>

            {/* Printable document card */}
            <div className="rounded-xl border bg-white p-6 space-y-5 shadow-sm print:border-0 print:shadow-none print:p-0">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
                <div>
                  {settings.logoUrl && (
                    <img src={settings.logoUrl} alt="Logo" className="mb-2 h-12 max-w-[180px] object-contain" />
                  )}
                  <h2 className="text-xl font-bold">Propuesta Comercial</h2>
                  <p className="text-sm text-muted-foreground">Preparada para: <strong>{clientName}</strong></p>
                </div>
                <div className="text-right text-xs text-muted-foreground">
                  <p>Fecha: {new Date().toLocaleDateString("es-CO")}</p>
                  {timeline && <p>Entrega estimada: {timeline}</p>}
                  <p className="mt-1 text-base font-bold text-brand">{totalLabel}</p>
                </div>
              </div>

              {chosenLines.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b bg-gray-50 text-left text-muted-foreground">
                        <th className="py-2 px-3 font-semibold">Servicio</th>
                        <th className="py-2 px-3 font-semibold">Modalidad</th>
                        <th className="py-2 px-3 text-right font-semibold">Tarifa</th>
                        <th className="py-2 px-3 text-center font-semibold">Cant. / Horas</th>
                        <th className="py-2 px-3 text-right font-semibold">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {chosenLines.map((l) => (
                        <tr key={l.id}>
                          <td className="py-2 px-3 font-medium">{l.name}</td>
                          <td className="py-2 px-3 text-muted-foreground">{l.billingType === "hourly" ? "Por hora" : "Fijo"}</td>
                          <td className="py-2 px-3 text-right">{formatMoney(l.unitPrice, settings.currency)}</td>
                          <td className="py-2 px-3 text-center">{l.qty}</td>
                          <td className="py-2 px-3 text-right font-semibold">{formatMoney(l.lineTotal, settings.currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      {safeDiscount > 0 && (
                        <tr className="border-t">
                          <td colSpan={4} className="py-1.5 px-3 text-right text-muted-foreground">Descuento ({safeDiscount}%)</td>
                          <td className="py-1.5 px-3 text-right text-red-600">-{formatMoney(discountAmount, settings.currency)}</td>
                        </tr>
                      )}
                      <tr className="border-t bg-gray-50">
                        <td colSpan={4} className="py-2 px-3 text-right font-bold">Total</td>
                        <td className="py-2 px-3 text-right font-bold text-brand">{totalLabel}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}

              <div className="space-y-4">
                {sections.map((section) => (
                  <div key={section.id} className="rounded-lg border p-4 print:border-0 print:border-b print:rounded-none print:px-0">
                    <input
                      value={section.title}
                      onChange={(e) => updateSection(section.id, "title", e.target.value)}
                      className="text-sm font-bold border-0 bg-transparent p-0 w-full focus:outline-none mb-2"
                    />
                    <textarea
                      value={section.content}
                      onChange={(e) => updateSection(section.id, "content", e.target.value)}
                      rows={Math.max(3, section.content.split("\n").length)}
                      className="w-full text-xs text-muted-foreground border-0 bg-transparent p-0 focus:outline-none resize-none leading-relaxed"
                    />
                  </div>
                ))}
              </div>

              {settings.footerText && (
                <div className="border-t pt-4 text-center text-[11px] text-muted-foreground whitespace-pre-wrap">
                  {settings.footerText}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-lg bg-gray-900 px-4 py-3 text-sm text-white shadow-lg print:hidden">
          {toast}
        </div>
      )}
    </div>
  );
}
