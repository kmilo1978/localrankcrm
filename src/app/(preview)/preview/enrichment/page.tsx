"use client";
import { useState, useEffect } from "react";
import { ClipboardCopy, Database, ExternalLink, Search, Sparkles } from "lucide-react";
import { generateProbableEmails, checkDomainReputation } from "@/lib/email-tools";
import { crmAI, isAiConfigured, isAnyAiConfigured } from "@/lib/ai-client";

type EnrichmentTemplate = {
  id: string;
  name: string;
  description: string;
  fields: string[];
  sources: string[];
  icon: string;
};

const TEMPLATES: EnrichmentTemplate[] = [
  { id: "et1", name: "Email Finder", description: "Genera combinaciones probables de correo y evalúa la reputación del dominio", fields: ["nombre", "dominio"], sources: ["Permutación real", "Análisis dominio"], icon: "📧" },
  { id: "et2", name: "Company Info", description: "Analiza la empresa con IA y genera enlaces directos de investigación real", fields: ["nombre empresa", "dominio"], sources: ["IA interna", "Google / LinkedIn"], icon: "🏢" },
  { id: "et3", name: "Social Profiles", description: "Construye búsquedas exactas en LinkedIn, Instagram y X para encontrar perfiles reales", fields: ["nombre", "empresa"], sources: ["LinkedIn X-Ray", "Google Search"], icon: "💼" },
  { id: "et4", name: "Phone Verification", description: "Detecta indicativo de país, valida longitud y genera enlace directo de WhatsApp", fields: ["teléfono"], sources: ["Indicativos reales", "wa.me"], icon: "📞" },
  { id: "et5", name: "Tech Stack", description: "Genera enlaces reales para inspeccionar tecnologías, anuncios y SSL del sitio web", fields: ["dominio"], sources: ["BuiltWith", "Meta Ad Library", "SSL Labs"], icon: "⚡" },
  { id: "et6", name: "Domain Analysis", description: "Evalúa estructura del dominio y abre consultas reales de WHOIS y PageSpeed", fields: ["dominio"], sources: ["Reputación local", "WHOIS", "PageSpeed"], icon: "🌐" },
  { id: "et7", name: "Full Contact Enrichment", description: "Combina correos probables, búsquedas sociales y análisis IA en un solo reporte", fields: ["nombre", "empresa", "dominio"], sources: ["Email Finder", "LinkedIn", "IA interna"], icon: "🚀" },
];

const COUNTRY_CODES: Array<{ prefix: string; country: string }> = [
  { prefix: "+57", country: "Colombia" },
  { prefix: "+52", country: "México" },
  { prefix: "+1", country: "Estados Unidos / Canadá" },
  { prefix: "+34", country: "España" },
  { prefix: "+54", country: "Argentina" },
  { prefix: "+56", country: "Chile" },
  { prefix: "+51", country: "Perú" },
  { prefix: "+593", country: "Ecuador" },
  { prefix: "+58", country: "Venezuela" },
  { prefix: "+507", country: "Panamá" },
  { prefix: "+55", country: "Brasil" },
];

function cleanDomain(raw: string) {
  return raw.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").split("/")[0] || "";
}

export default function EnrichmentPage() {
  const [search, setSearch] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState<EnrichmentTemplate | null>(TEMPLATES[0]!);
  const [inputData, setInputData] = useState<Record<string, string>>({});
  const [result, setResult] = useState<string | null>(null);
  const [links, setLinks] = useState<Array<{ label: string; url: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [aiReady, setAiReady] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    setAiReady(isAiConfigured());
    void isAnyAiConfigured().then((ok) => setAiReady(ok));
  }, []);

  function notify(m: string) {
    setToast(m);
    setTimeout(() => setToast(""), 2500);
  }

  const filtered = TEMPLATES.filter(
    (t) =>
      !search ||
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.description.toLowerCase().includes(search.toLowerCase())
  );

  async function runEnrichment() {
    if (!selectedTemplate) return;
    setLoading(true);
    setResult(null);
    setLinks([]);

    const nombre = (inputData.nombre || "").trim();
    const empresa = (inputData.empresa || inputData["nombre empresa"] || "").trim();
    const dominio = cleanDomain(inputData.dominio || "");
    const telefono = (inputData["teléfono"] || "").trim();

    try {
      if (selectedTemplate.name === "Email Finder") {
        if (!nombre || !dominio) {
          setResult("Ingresa el nombre completo y el dominio de la empresa (ej: empresa.com).");
        } else {
          const candidates = generateProbableEmails(nombre, dominio);
          const rep = checkDomainReputation(dominio);
          const text = [
            `Dominio analizado: ${dominio}`,
            `Tipo: ${rep.type} · Puntaje: ${rep.score}/100 (${rep.details})`,
            ``,
            `Combinaciones más probables:`,
            ...candidates.map((c) => `• ${c.email}  (${c.pattern} · ${c.confidence}%)`),
            ``,
            `Nota: estas combinaciones se basan en patrones corporativos reales. Para confirmar entrega exacta, valida al enviar o conecta un verificador SMTP.`,
          ].join("\n");
          setResult(text);
          setLinks([
            { label: "Buscar email en Google", url: `https://www.google.com/search?q=${encodeURIComponent(`"${nombre}" "@${dominio}"`)}` },
          ]);
        }
      } else if (selectedTemplate.name === "Phone Verification") {
        const digits = telefono.replace(/\D/g, "");
        if (digits.length < 7) {
          setResult("Ingresa un número válido con al menos 7 dígitos (idealmente con indicativo, ej: +57 300 123 4567).");
        } else {
          const withPlus = telefono.startsWith("+") ? `+${digits}` : digits.length === 10 ? `+57${digits}` : `+${digits}`;
          const matched = COUNTRY_CODES.find((c) => withPlus.startsWith(c.prefix));
          const waDigits = withPlus.replace(/\D/g, "");
          setResult(
            [
              `Número normalizado: ${withPlus}`,
              `Dígitos: ${waDigits.length} (${waDigits.length >= 10 && waDigits.length <= 15 ? "Longitud válida" : "Revisar longitud"})`,
              `País detectado: ${matched ? `${matched.country} (${matched.prefix})` : "Indicativo no reconocido en lista rápida"}`,
              ``,
              `Enlace directo listo para probar si tiene WhatsApp:`,
              `https://wa.me/${waDigits}`,
            ].join("\n")
          );
          setLinks([{ label: "Abrir en WhatsApp", url: `https://wa.me/${waDigits}` }]);
        }
      } else if (selectedTemplate.name === "Social Profiles") {
        const qBase = [nombre, empresa].filter(Boolean).join(" ").trim();
        if (!qBase) {
          setResult("Ingresa al menos un nombre o una empresa.");
        } else {
          setLinks([
            { label: "Buscar en LinkedIn", url: `https://www.google.com/search?q=${encodeURIComponent(`site:linkedin.com/in ${qBase}`)}` },
            { label: "Buscar en Instagram", url: `https://www.google.com/search?q=${encodeURIComponent(`site:instagram.com ${qBase}`)}` },
            { label: "Buscar en X / Twitter", url: `https://www.google.com/search?q=${encodeURIComponent(`site:x.com OR site:twitter.com ${qBase}`)}` },
            { label: "Buscar en Facebook", url: `https://www.google.com/search?q=${encodeURIComponent(`site:facebook.com ${qBase}`)}` },
          ]);
          setResult(`Enlaces reales generados para "${qBase}". Ábrelos para ver los perfiles públicos exactos sin datos inventados.`);
        }
      } else if (selectedTemplate.name === "Tech Stack") {
        if (!dominio) {
          setResult("Ingresa un dominio web (ej: localrank.com.co).");
        } else {
          setLinks([
            { label: "Ver tecnologías (BuiltWith)", url: `https://builtwith.com/${encodeURIComponent(dominio)}` },
            { label: "Velocidad y SEO (PageSpeed)", url: `https://pagespeed.web.dev/analysis?url=${encodeURIComponent(`https://${dominio}`)}` },
            { label: "Anuncios activos (Meta Ad Library)", url: `https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=CO&q=${encodeURIComponent(dominio)}` },
          ]);
          setResult(`Herramientas reales listas para auditar "${dominio}". Pulsa cualquiera de los botones abajo para ver datos en vivo.`);
        }
      } else if (selectedTemplate.name === "Domain Analysis") {
        if (!dominio) {
          setResult("Ingresa un dominio web (ej: empresa.com).");
        } else {
          const rep = checkDomainReputation(dominio);
          setResult(
            [
              `Dominio: ${dominio}`,
              `Clasificación: ${rep.type}`,
              `Puntaje local: ${rep.score}/100`,
              `Detalle: ${rep.details}`,
            ].join("\n")
          );
          setLinks([
            { label: "WHOIS (who.is)", url: `https://who.is/whois/${encodeURIComponent(dominio)}` },
            { label: "PageSpeed Insights", url: `https://pagespeed.web.dev/analysis?url=${encodeURIComponent(`https://${dominio}`)}` },
            { label: "Abrir sitio web", url: `https://${dominio}` },
          ]);
        }
      } else {
        // Company Info & Full Contact Enrichment (real AI + real links)
        const parts: string[] = [];
        if (nombre && dominio) {
          const emails = generateProbableEmails(nombre, dominio).slice(0, 4);
          parts.push(`Correos probables:\n${emails.map((e) => `• ${e.email}`).join("\n")}`);
        }
        const generatedLinks: Array<{ label: string; url: string }> = [];
        if (nombre || empresa) {
          generatedLinks.push({
            label: "Google / Noticias",
            url: `https://www.google.com/search?q=${encodeURIComponent([nombre, empresa, dominio].filter(Boolean).join(" "))}`,
          });
          generatedLinks.push({
            label: "LinkedIn",
            url: `https://www.google.com/search?q=${encodeURIComponent(`site:linkedin.com ${[nombre, empresa].filter(Boolean).join(" ")}`)}`,
          });
        }
        if (dominio) {
          generatedLinks.push({
            label: "PageSpeed",
            url: `https://pagespeed.web.dev/analysis?url=${encodeURIComponent(`https://${dominio}`)}`,
          });
        }
        setLinks(generatedLinks);

        if (aiReady || isAiConfigured()) {
          const aiText = await crmAI(
            `Eres un analista comercial B2B. Prepara un resumen corto de investigación y preguntas de calificación para:\n` +
              `Nombre: ${nombre || "No especificado"}\n` +
              `Empresa: ${empresa || "No especificada"}\n` +
              `Dominio: ${dominio || "No especificado"}\n\n` +
              `NO inventes cifras privadas ni ingresos exactos. Entrega:\n1. Qué verificar antes de llamar\n2. 3 preguntas clave para abrir conversación\n3. Posibles oportunidades de servicio digital.`
          );
          parts.push(aiText);
        } else {
          parts.push(
            `Para un análisis comercial automático adicional, conecta una clave de IA en Ajustes → IA / APIs.\nMientras tanto usa los enlaces directos abajo para investigar información real.`
          );
        }
        setResult(parts.join("\n\n"));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Database className="h-6 w-6 text-brand" />
            Enriquecimiento de datos
          </h1>
          <p className="text-sm text-muted-foreground">
            Herramientas reales sin datos inventados: combinaciones de correo, indicativos y WhatsApp, análisis de dominio, enlaces de investigación e IA.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Templates */}
          <div className="lg:col-span-2">
            <div className="mb-4 relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar herramienta..."
                className="w-full rounded-lg border bg-white py-2.5 pl-10 pr-4 text-sm focus:border-brand focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filtered.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setSelectedTemplate(t);
                    setInputData({});
                    setResult(null);
                    setLinks([]);
                  }}
                  className={`rounded-lg border bg-white p-4 text-left hover:shadow-sm transition-shadow ${selectedTemplate?.id === t.id ? "border-brand ring-2 ring-brand/20" : ""}`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xl">{t.icon}</span>
                    <h3 className="text-sm font-semibold">{t.name}</h3>
                  </div>
                  <p className="text-xs text-muted-foreground mb-2">{t.description}</p>
                  <div className="flex flex-wrap gap-1">
                    {t.sources.map((s) => (
                      <span key={s} className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-700">
                        {s}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Execution panel */}
          <div className="lg:col-span-1">
            <div className="rounded-xl border bg-white p-5 sticky top-6 space-y-4">
              {selectedTemplate ? (
                <>
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{selectedTemplate.icon}</span>
                    <h3 className="text-sm font-bold">{selectedTemplate.name}</h3>
                  </div>
                  <div className="space-y-2.5">
                    {selectedTemplate.fields.map((field) => (
                      <div key={field}>
                        <label className="text-[11px] font-medium capitalize text-muted-foreground">
                          {field}
                        </label>
                        <input
                          value={inputData[field] || ""}
                          onChange={(e) => setInputData((prev) => ({ ...prev, [field]: e.target.value }))}
                          placeholder={`Ingresa ${field}...`}
                          className="mt-1 w-full rounded-md border px-3 py-2 text-xs focus:border-brand focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                  <button
                    onClick={runEnrichment}
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-2 rounded-md bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
                  >
                    <Sparkles className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                    {loading ? "Analizando..." : "Ejecutar análisis"}
                  </button>

                  {result && (
                    <div className="space-y-2.5 pt-2 border-t">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-gray-700">Resultado</span>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(result);
                            notify("Resultado copiado");
                          }}
                          className="flex items-center gap-1 text-[10px] text-brand hover:underline"
                        >
                          <ClipboardCopy className="h-3 w-3" />
                          Copiar
                        </button>
                      </div>
                      <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-50 border p-3 text-[11px] leading-relaxed">
                        {result}
                      </pre>
                    </div>
                  )}

                  {links.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {links.map((lk) => (
                        <a
                          key={lk.url}
                          href={lk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between rounded-md border px-3 py-2 text-xs font-medium text-brand hover:bg-brand/5"
                        >
                          <span>{lk.label}</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-muted-foreground text-center py-8">
                  Selecciona una herramienta para empezar.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-lg bg-gray-900 px-4 py-3 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
