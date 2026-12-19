"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  ClipboardCopy,
  Download,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { generateId, loadFromStorage, saveToStorage } from "@/lib/local-storage";
import { exportToCSV } from "@/lib/email-tools";
import { crmAI, isAiConfigured, isAnyAiConfigured } from "@/lib/ai-client";

type UnifiedLead = {
  id: string;
  source: "Contactos" | "Prospección" | "Proveedores" | "LinkedIn";
  name: string;
  role: string;
  company: string;
  category: string;
  location: string;
  email: string;
  phone: string;
  website: string;
};

export default function LeadFinderPage() {
  const [tab, setTab] = useState<"local" | "ai">("local");
  const [allRecords, setAllRecords] = useState<UnifiedLead[]>([]);
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [onlyWithContact, setOnlyWithContact] = useState(false);

  // AI Prospector
  const [targetRole, setTargetRole] = useState("");
  const [targetIndustry, setTargetIndustry] = useState("");
  const [targetCity, setTargetCity] = useState("Medellín, Colombia");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPlan, setAiPlan] = useState("");
  const [aiReady, setAiReady] = useState(false);

  const [toast, setToast] = useState("");

  useEffect(() => {
    const unified: UnifiedLead[] = [];

    const contacts = loadFromStorage<Array<Record<string, unknown>>>("contacts", []);
    contacts
      .filter((c) => !c.archived)
      .forEach((c) => {
        unified.push({
          id: `ct_${String(c.id || generateId())}`,
          source: "Contactos",
          name: String(c.name || "Sin nombre"),
          role: String(c.role || ""),
          company: String(c.company || ""),
          category: Array.isArray(c.tags) ? c.tags.join(", ") : "",
          location: "",
          email: String(c.email || ""),
          phone: String(c.phone || ""),
          website: "",
        });
      });

    const cold = loadFromStorage<Array<Record<string, unknown>>>("cold_contacts", []);
    cold.forEach((c) => {
      unified.push({
        id: `cc_${String(c.id || generateId())}`,
        source: "Prospección",
        name: String(c.name || "Sin nombre"),
        role: "",
        company: String(c.category || ""),
        category: String(c.clase || c.category || ""),
        location: String(c.address || ""),
        email: "",
        phone: String(c.phone || ""),
        website: String(c.website || ""),
      });
    });

    const suppliers = loadFromStorage<Array<Record<string, unknown>>>("suppliers", []);
    suppliers.forEach((s) => {
      unified.push({
        id: `sp_${String(s.id || generateId())}`,
        source: "Proveedores",
        name: String(s.contact || s.name || "Sin nombre"),
        role: "Proveedor",
        company: String(s.name || ""),
        category: String(s.category || ""),
        location: "",
        email: String(s.email || ""),
        phone: String(s.phone || ""),
        website: String(s.website || ""),
      });
    });

    const li = loadFromStorage<Array<{ id?: string; profile?: { name?: string; headline?: string; location?: string }; company?: { name?: string }; contact?: { email?: string; phone?: string } }>>("linkedin_profiles", []);
    li.forEach((p) => {
      unified.push({
        id: `li_${String(p.id || generateId())}`,
        source: "LinkedIn",
        name: p.profile?.name || "Perfil LinkedIn",
        role: p.profile?.headline || "",
        company: p.company?.name || "",
        category: "LinkedIn",
        location: p.profile?.location || "",
        email: p.contact?.email || "",
        phone: p.contact?.phone || "",
        website: "",
      });
    });

    setAllRecords(unified);
    setAiReady(isAiConfigured());
    void isAnyAiConfigured().then((ok) => setAiReady(ok));
  }, []);

  function notify(m: string) {
    setToast(m);
    setTimeout(() => setToast(""), 2500);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRecords.filter((r) => {
      if (sourceFilter !== "all" && r.source !== sourceFilter) return false;
      if (onlyWithContact && !r.email && !r.phone) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.company.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.location.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q)
      );
    });
  }, [allRecords, query, sourceFilter, onlyWithContact]);

  function addToPipeline(lead: UnifiedLead) {
    const leads = loadFromStorage<Array<Record<string, unknown>>>("leads", []);
    const newLead = {
      id: generateId(),
      name: lead.name,
      company: lead.company || lead.category,
      value: "$0",
      stageId: "s1",
      source: lead.source,
      temperature: "warm",
      whatsapp: lead.phone,
      email: lead.email,
      notes: [],
      reminders: [],
    };
    saveToStorage("leads", [newLead, ...leads]);
    notify(`${lead.name} enviado al Pipeline`);
  }

  function exportResults() {
    exportToCSV(
      filtered.map((r) => ({
        Origen: r.source,
        Nombre: r.name,
        Cargo: r.role,
        Empresa: r.company,
        Categoria: r.category,
        Ubicacion: r.location,
        Email: r.email,
        Telefono: r.phone,
        Web: r.website,
      })),
      "leads-busqueda-localrank"
    );
    notify(`Exportados ${filtered.length} registros a CSV`);
  }

  const linkedinXrayUrl = useMemo(() => {
    const parts = [
      "site:linkedin.com/in",
      targetRole ? `"${targetRole}"` : "",
      targetIndustry ? `"${targetIndustry}"` : "",
      targetCity ? `"${targetCity}"` : "",
    ].filter(Boolean);
    return `https://www.google.com/search?q=${encodeURIComponent(parts.join(" "))}`;
  }, [targetRole, targetIndustry, targetCity]);

  const googleMapsUrl = useMemo(() => {
    const q = [targetIndustry || targetRole, targetCity].filter(Boolean).join(" ");
    return `https://www.google.com/maps/search/${encodeURIComponent(q || "empresas")}`;
  }, [targetRole, targetIndustry, targetCity]);

  async function generateAiProspection() {
    if (!targetRole.trim() && !targetIndustry.trim()) return;
    setAiLoading(true);
    try {
      if (aiReady || isAiConfigured()) {
        const res = await crmAI(`Eres un especialista en prospección B2B en español.
Ayúdame a encontrar y abordar este cliente ideal:
- Cargo / decisor: ${targetRole || "Dueño / Gerente"}
- Industria / nicho: ${targetIndustry || "Por definir"}
- Ciudad / país: ${targetCity || "Colombia"}

Entrega de forma clara y accionable:
1. 3 búsquedas exactas para Google / LinkedIn X-Ray
2. 3 señales para identificar un prospecto caliente
3. 1 mensaje corto de primer contacto para WhatsApp (máx. 3 líneas)
4. 1 correo corto de primer contacto con asunto`);
        setAiPlan(res);
      } else {
        setAiPlan(
          `Sin clave de IA configurada — aquí tienes tu plantilla rápida:\n\n` +
            `• Búsqueda Google/LinkedIn: site:linkedin.com/in "${targetRole || "CEO"}" "${targetIndustry || ""}" "${targetCity}"\n` +
            `• WhatsApp inicial: Hola, vi tu negocio de ${targetIndustry || "tu sector"} en ${targetCity}. Ayudamos a empresas similares a conseguir más clientes con estrategia digital. ¿Te muestro en 2 minutos cómo funciona?`
        );
      }
    } finally {
      setAiLoading(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Users className="h-6 w-6 text-brand" />
              Lead Finder B2B
            </h1>
            <p className="text-sm text-muted-foreground">
              Busca en tus <strong>{allRecords.length}</strong> registros reales (Contactos, Prospección, Proveedores y LinkedIn) o genera búsquedas reales externas con IA.
            </p>
          </div>
          <div className="flex rounded-md border bg-white p-0.5">
            <button
              onClick={() => setTab("local")}
              className={`rounded px-3 py-1.5 text-xs font-medium ${tab === "local" ? "bg-brand text-white" : "hover:bg-gray-50"}`}
            >
              Mi base real ({allRecords.length})
            </button>
            <button
              onClick={() => setTab("ai")}
              className={`rounded px-3 py-1.5 text-xs font-medium ${tab === "ai" ? "bg-brand text-white" : "hover:bg-gray-50"}`}
            >
              Buscar afuera + IA
            </button>
          </div>
        </div>

        {tab === "local" && (
          <div className="space-y-4">
            <div className="rounded-xl border bg-white p-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar nombre, empresa, ciudad, categoría, teléfono o correo..."
                    className="w-full rounded-md border py-2 pl-9 pr-3 text-sm focus:border-brand focus:outline-none"
                  />
                </div>
                <select
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value)}
                  className="rounded-md border px-3 py-2 text-sm"
                >
                  <option value="all">Todas las fuentes</option>
                  <option value="Contactos">Contactos</option>
                  <option value="Prospección">Prospección</option>
                  <option value="Proveedores">Proveedores</option>
                  <option value="LinkedIn">LinkedIn</option>
                </select>
                <label className="flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyWithContact}
                    onChange={(e) => setOnlyWithContact(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  Solo con tel/email
                </label>
                <button
                  onClick={exportResults}
                  disabled={filtered.length === 0}
                  className="flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium hover:bg-gray-50 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar CSV
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                Mostrando <strong>{filtered.length}</strong> de {allRecords.length} registros reales.
              </p>
            </div>

            {filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed bg-white py-12 text-center text-sm text-muted-foreground">
                No se encontraron coincidencias en tu base real. Prueba la pestaña <strong>Buscar afuera + IA</strong>.
              </div>
            ) : (
              <div className="space-y-2">
                {filtered.slice(0, 80).map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white p-3.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{r.name}</span>
                        <span className="rounded bg-brand/10 px-2 py-0.5 text-[10px] font-medium text-brand">
                          {r.source}
                        </span>
                        {r.category && (
                          <span className="rounded bg-gray-100 px-2 py-0.5 text-[10px] text-gray-700">
                            {r.category}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        {r.company && <span className="flex items-center gap-1"><Building2 className="h-3 w-3" />{r.company}</span>}
                        {r.location && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{r.location}</span>}
                        {r.email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{r.email}</span>}
                        {r.phone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{r.phone}</span>}
                      </div>
                    </div>
                    <button
                      onClick={() => addToPipeline(r)}
                      className="flex items-center gap-1 rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Al Pipeline
                    </button>
                  </div>
                ))}
                {filtered.length > 80 && (
                  <p className="text-center text-xs text-muted-foreground py-2">
                    Mostrando los primeros 80 resultados. Usa el buscador o exporta a CSV para ver los {filtered.length}.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {tab === "ai" && (
          <div className="space-y-4">
            <div className="rounded-xl border bg-white p-5 space-y-4">
              <h2 className="text-sm font-semibold">Encuentra nuevos clientes reales en LinkedIn y Google Maps</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder="Cargo (ej: Director Comercial, Dueño)"
                  className="rounded-md border px-3 py-2 text-sm focus:border-brand focus:outline-none"
                />
                <input
                  value={targetIndustry}
                  onChange={(e) => setTargetIndustry(e.target.value)}
                  placeholder="Nicho (ej: Clínica dental, Restaurante)"
                  className="rounded-md border px-3 py-2 text-sm focus:border-brand focus:outline-none"
                />
                <input
                  value={targetCity}
                  onChange={(e) => setTargetCity(e.target.value)}
                  placeholder="Ciudad / País"
                  className="rounded-md border px-3 py-2 text-sm focus:border-brand focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={linkedinXrayUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium hover:bg-gray-50"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-brand" />
                  Abrir búsqueda real en LinkedIn (Google)
                </a>
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium hover:bg-gray-50"
                >
                  <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                  Abrir negocios en Google Maps
                </a>
                <button
                  onClick={generateAiProspection}
                  disabled={(!targetRole.trim() && !targetIndustry.trim()) || aiLoading}
                  className="flex items-center gap-1.5 rounded-md bg-purple-600 px-4 py-2 text-xs font-medium text-white hover:bg-purple-700 disabled:opacity-50"
                >
                  <Sparkles className={`h-3.5 w-3.5 ${aiLoading ? "animate-spin" : ""}`} />
                  {aiLoading ? "Generando estrategia..." : "Generar mensajes con IA"}
                </button>
              </div>
            </div>

            {aiPlan && (
              <div className="rounded-xl border bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Estrategia y mensajes listos para usar</h3>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(aiPlan);
                      notify("Copiado al portapapeles");
                    }}
                    className="flex items-center gap-1 rounded border px-2.5 py-1 text-xs hover:bg-gray-50"
                  >
                    <ClipboardCopy className="h-3 w-3" />
                    Copiar
                  </button>
                </div>
                <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 border p-4 text-xs leading-relaxed">
                  {aiPlan}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 rounded-lg bg-gray-900 px-4 py-3 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
