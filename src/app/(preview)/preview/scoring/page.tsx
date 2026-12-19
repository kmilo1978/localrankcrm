"use client";
import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Flame, Plus, Search, Star, Trash2, TrendingUp, Users } from "lucide-react";
import { loadFromStorage, saveToStorage, generateId } from "@/lib/local-storage";

type ScoreCategory = "icp" | "engagement" | "data" | "intent";
type RuleKey =
  | "has_email"
  | "has_phone"
  | "has_company"
  | "has_role"
  | "has_website"
  | "has_tags"
  | "has_notes"
  | "has_reminders"
  | "in_pipeline"
  | "pipeline_hot"
  | "has_proposal"
  | "custom_keyword";

type ScoreRule = {
  id: string;
  category: ScoreCategory;
  field: string;
  condition: string;
  points: number;
  active: boolean;
  ruleKey?: RuleKey;
  keyword?: string;
};

type ContactRecord = {
  id: string;
  name?: string;
  phone?: string;
  email?: string;
  company?: string;
  role?: string;
  archived?: boolean;
  tags?: string[];
  notes?: Array<{ content?: string }>;
  reminders?: Array<{ text?: string; done?: boolean }>;
  customFields?: Array<{ label?: string; value?: string }>;
};

type LeadRecord = {
  id: string;
  name?: string;
  company?: string;
  email?: string;
  whatsapp?: string;
  temperature?: "hot" | "warm" | "cold";
  tags?: string[];
  notes?: Array<{ content?: string }>;
};

type ProposalRecord = {
  id: string;
  client?: string;
  status?: string;
};

const CATEGORIES: Record<ScoreCategory, { label: string; color: string }> = {
  icp: { label: "ICP Match", color: "bg-blue-100 text-blue-800" },
  engagement: { label: "Engagement", color: "bg-green-100 text-green-800" },
  data: { label: "Completitud datos", color: "bg-amber-100 text-amber-800" },
  intent: { label: "Señales de intención", color: "bg-purple-100 text-purple-800" },
};

const SEED: ScoreRule[] = [
  { id: "sr_email", category: "data", field: "Tiene correo electrónico", condition: "field", points: 10, active: true, ruleKey: "has_email" },
  { id: "sr_phone", category: "data", field: "Tiene teléfono / WhatsApp", condition: "field", points: 10, active: true, ruleKey: "has_phone" },
  { id: "sr_company", category: "data", field: "Tiene empresa", condition: "field", points: 10, active: true, ruleKey: "has_company" },
  { id: "sr_role", category: "icp", field: "Tiene cargo o rol definido", condition: "match", points: 10, active: true, ruleKey: "has_role" },
  { id: "sr_web", category: "icp", field: "Tiene sitio web o LinkedIn en campos extra", condition: "match", points: 10, active: true, ruleKey: "has_website" },
  { id: "sr_tags", category: "icp", field: "Tiene etiquetas clasificadas", condition: "match", points: 10, active: true, ruleKey: "has_tags" },
  { id: "sr_notes", category: "engagement", field: "Tiene notas o resúmenes de reunión", condition: "action", points: 15, active: true, ruleKey: "has_notes" },
  { id: "sr_rem", category: "engagement", field: "Tiene recordatorios de seguimiento", condition: "action", points: 10, active: true, ruleKey: "has_reminders" },
  { id: "sr_pipe", category: "intent", field: "Está activo en el Pipeline", condition: "signal", points: 20, active: true, ruleKey: "in_pipeline" },
  { id: "sr_hot", category: "intent", field: "Temperatura Caliente en Pipeline", condition: "signal", points: 25, active: true, ruleKey: "pipeline_hot" },
  { id: "sr_prop", category: "intent", field: "Tiene propuesta creada o enviada", condition: "signal", points: 20, active: true, ruleKey: "has_proposal" },
];

function inferRuleKey(rule: ScoreRule): RuleKey {
  if (rule.ruleKey) return rule.ruleKey;
  const f = rule.field.toLowerCase();
  if (f.includes("email") || f.includes("correo")) return "has_email";
  if (f.includes("teléfono") || f.includes("telefono") || f.includes("whatsapp")) return "has_phone";
  if (f.includes("empresa") || f.includes("compañía")) return "has_company";
  if (f.includes("cargo") || f.includes("rol")) return "has_role";
  if (f.includes("web") || f.includes("linkedin")) return "has_website";
  if (f.includes("etiqueta")) return "has_tags";
  if (f.includes("nota") || f.includes("reunión") || f.includes("reunion")) return "has_notes";
  if (f.includes("recordatorio")) return "has_reminders";
  if (f.includes("caliente")) return "pipeline_hot";
  if (f.includes("pipeline")) return "in_pipeline";
  if (f.includes("propuesta") || f.includes("demo")) return "has_proposal";
  return "custom_keyword";
}

function norm(s?: string) {
  return (s || "").trim().toLowerCase();
}

export default function ScoringPage() {
  const pathname = usePathname();
  const contactsHref = pathname.startsWith("/preview") ? "/preview/contacts" : "/contacts";

  const [tab, setTab] = useState<"ranking" | "rules">("ranking");
  const [rules, setRules] = useState<ScoreRule[]>([]);
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [proposals, setProposals] = useState<ProposalRecord[]>([]);
  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState<"all" | "hot" | "warm" | "cold">("all");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const storedRules = loadFromStorage<ScoreRule[]>("scoring_rules", SEED);
    const hasModernKeys = storedRules.some((r) => Boolean(r.ruleKey));
    setRules(hasModernKeys ? storedRules : SEED);
    setContacts(loadFromStorage<ContactRecord[]>("contacts", []));
    setLeads(loadFromStorage<LeadRecord[]>("leads", []));
    setProposals(loadFromStorage<ProposalRecord[]>("proposals", []));
  }, []);

  function save(u: ScoreRule[]) {
    setRules(u);
    saveToStorage("scoring_rules", u);
  }

  function addRule(category: ScoreCategory) {
    save([
      ...rules,
      {
        id: generateId(),
        category,
        field: "Etiqueta o palabra clave (ej: VIP)",
        condition: "match",
        points: 10,
        active: true,
        ruleKey: "custom_keyword",
        keyword: "",
      },
    ]);
  }

  function updateRule(id: string, patch: Partial<ScoreRule>) {
    save(rules.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function removeRule(id: string) {
    save(rules.filter((r) => r.id !== id));
  }

  function resetDefaultRules() {
    save(SEED);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function handleSave() {
    saveToStorage("scoring_rules", rules);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  const activeRules = useMemo(() => rules.filter((r) => r.active && r.points > 0), [rules]);
  const maxScore = useMemo(() => activeRules.reduce((s, r) => s + r.points, 0), [activeRules]);

  const rankedContacts = useMemo(() => {
    const activeContacts = contacts.filter((c) => !c.archived);

    return activeContacts
      .map((c) => {
        const cName = norm(c.name);
        const cEmail = norm(c.email);
        const cCompany = norm(c.company);

        const matchingLead = leads.find(
          (l) =>
            (cEmail && norm(l.email) === cEmail) ||
            (cName && norm(l.name) === cName) ||
            (cCompany && cCompany.length > 2 && norm(l.company) === cCompany)
        );

        const hasProposal = proposals.some(
          (p) =>
            (cName && norm(p.client).includes(cName)) ||
            (cCompany && cCompany.length > 2 && norm(p.client).includes(cCompany))
        );

        const searchable = [
          c.name,
          c.company,
          c.role,
          ...(c.tags || []),
          ...(c.notes || []).map((n) => n.content || ""),
          ...(c.customFields || []).map((f) => `${f.label || ""} ${f.value || ""}`),
          ...(matchingLead?.tags || []),
        ]
          .join(" ")
          .toLowerCase();

        const reasons: Array<{ label: string; points: number; category: ScoreCategory }> = [];
        let points = 0;

        for (const rule of activeRules) {
          const key = inferRuleKey(rule);
          let matched = false;

          switch (key) {
            case "has_email":
              matched = Boolean(c.email?.trim());
              break;
            case "has_phone":
              matched = Boolean(c.phone?.trim() || matchingLead?.whatsapp?.trim());
              break;
            case "has_company":
              matched = Boolean(c.company?.trim() || matchingLead?.company?.trim());
              break;
            case "has_role":
              matched = Boolean(c.role?.trim());
              break;
            case "has_website":
              matched = Boolean(
                (c.customFields || []).some(
                  (f) =>
                    /web|sitio|url|linkedin|instagram/i.test(f.label || "") && Boolean(f.value?.trim())
                ) || searchable.includes("http") || searchable.includes("www.")
              );
              break;
            case "has_tags":
              matched = Boolean((c.tags && c.tags.length > 0) || (matchingLead?.tags && matchingLead.tags.length > 0));
              break;
            case "has_notes":
              matched = Boolean(
                (c.notes && c.notes.length > 0) || (matchingLead?.notes && matchingLead.notes.length > 0)
              );
              break;
            case "has_reminders":
              matched = Boolean(c.reminders && c.reminders.length > 0);
              break;
            case "in_pipeline":
              matched = Boolean(matchingLead);
              break;
            case "pipeline_hot":
              matched = matchingLead?.temperature === "hot";
              break;
            case "has_proposal":
              matched = hasProposal;
              break;
            case "custom_keyword": {
              const kw = norm(rule.keyword || rule.field);
              matched = kw.length >= 2 && searchable.includes(kw);
              break;
            }
          }

          if (matched) {
            points += rule.points;
            reasons.push({
              label: key === "custom_keyword" ? (rule.keyword || rule.field) : rule.field,
              points: rule.points,
              category: rule.category,
            });
          }
        }

        const pct = maxScore > 0 ? Math.min(100, Math.round((points / maxScore) * 100)) : 0;
        const tier: "hot" | "warm" | "cold" = pct >= 60 ? "hot" : pct >= 35 ? "warm" : "cold";

        return {
          id: c.id,
          name: c.name || "Sin nombre",
          company: c.company || matchingLead?.company || "",
          email: c.email || "",
          points,
          pct,
          tier,
          reasons,
          inPipeline: Boolean(matchingLead),
        };
      })
      .sort((a, b) => b.points - a.points);
  }, [contacts, leads, proposals, activeRules, maxScore]);

  const filteredRanking = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rankedContacts.filter((item) => {
      if (tierFilter !== "all" && item.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.company.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q)
      );
    });
  }, [rankedContacts, search, tierFilter]);

  const counts = useMemo(
    () => ({
      hot: rankedContacts.filter((x) => x.tier === "hot").length,
      warm: rankedContacts.filter((x) => x.tier === "warm").length,
      cold: rankedContacts.filter((x) => x.tier === "cold").length,
    }),
    [rankedContacts]
  );

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Star className="h-6 w-6 text-brand" />
              Motor de Scoring Real
            </h1>
            <p className="text-sm text-muted-foreground">
              Calculado en vivo usando tus <strong>{rankedContacts.length}</strong> contactos reales, Pipeline y Propuestas. Máximo: <strong>{maxScore} pts</strong>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-md border bg-white p-0.5">
              <button
                onClick={() => setTab("ranking")}
                className={`rounded px-3 py-1.5 text-xs font-medium ${tab === "ranking" ? "bg-brand text-white" : "hover:bg-gray-50"}`}
              >
                Ranking real
              </button>
              <button
                onClick={() => setTab("rules")}
                className={`rounded px-3 py-1.5 text-xs font-medium ${tab === "rules" ? "bg-brand text-white" : "hover:bg-gray-50"}`}
              >
                Reglas ({activeRules.length})
              </button>
            </div>
            {tab === "rules" && (
              <button
                onClick={handleSave}
                className="rounded-md bg-brand px-4 py-2 text-xs font-medium text-white hover:bg-brand-hover"
              >
                {saved ? "✓ Guardado" : "Guardar"}
              </button>
            )}
          </div>
        </div>

        {/* Ranking tab */}
        {tab === "ranking" && (
          <div className="space-y-4">
            {/* Summary cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <button
                onClick={() => setTierFilter("all")}
                className={`rounded-lg border bg-white p-3 text-left transition-colors ${tierFilter === "all" ? "border-brand ring-1 ring-brand/30" : "hover:bg-gray-50"}`}
              >
                <p className="text-xs text-muted-foreground">Evaluados</p>
                <p className="text-xl font-bold">{rankedContacts.length}</p>
              </button>
              <button
                onClick={() => setTierFilter("hot")}
                className={`rounded-lg border bg-white p-3 text-left transition-colors ${tierFilter === "hot" ? "border-red-400 ring-1 ring-red-200" : "hover:bg-gray-50"}`}
              >
                <p className="text-xs text-red-700 flex items-center gap-1"><Flame className="h-3.5 w-3.5" />Calientes (≥60%)</p>
                <p className="text-xl font-bold text-red-700">{counts.hot}</p>
              </button>
              <button
                onClick={() => setTierFilter("warm")}
                className={`rounded-lg border bg-white p-3 text-left transition-colors ${tierFilter === "warm" ? "border-amber-400 ring-1 ring-amber-200" : "hover:bg-gray-50"}`}
              >
                <p className="text-xs text-amber-800">Tibios (35–59%)</p>
                <p className="text-xl font-bold text-amber-700">{counts.warm}</p>
              </button>
              <button
                onClick={() => setTierFilter("cold")}
                className={`rounded-lg border bg-white p-3 text-left transition-colors ${tierFilter === "cold" ? "border-slate-400 ring-1 ring-slate-200" : "hover:bg-gray-50"}`}
              >
                <p className="text-xs text-slate-700">Fríos (&lt;35%)</p>
                <p className="text-xl font-bold text-slate-700">{counts.cold}</p>
              </button>
            </div>

            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar contacto, empresa o correo..."
                className="w-full rounded-lg border bg-white py-2 pl-9 pr-3 text-sm focus:border-brand focus:outline-none"
              />
            </div>

            {/* List */}
            {filteredRanking.length === 0 ? (
              <div className="rounded-lg border bg-white p-10 text-center text-sm text-muted-foreground">
                <Users className="mx-auto mb-2 h-8 w-8 opacity-40" />
                No hay contactos que coincidan con este filtro.{" "}
                <Link href={contactsHref} className="text-brand underline">
                  Ir a Contactos
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredRanking.map((item) => (
                  <div key={item.id} className="rounded-lg border bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link href={contactsHref} className="text-sm font-semibold hover:text-brand">
                            {item.name}
                          </Link>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              item.tier === "hot"
                                ? "bg-red-100 text-red-800"
                                : item.tier === "warm"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {item.tier === "hot" ? "Caliente" : item.tier === "warm" ? "Tibio" : "Frío"}
                          </span>
                          {item.inPipeline && (
                            <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-medium text-brand">
                              En Pipeline
                            </span>
                          )}
                        </div>
                        {(item.company || item.email) && (
                          <p className="text-xs text-muted-foreground truncate">
                            {[item.company, item.email].filter(Boolean).join(" · ")}
                          </p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-base font-bold text-brand">
                          {item.points} pts <span className="text-xs font-medium text-muted-foreground">({item.pct}%)</span>
                        </p>
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                      <div
                        className={`h-full rounded-full ${
                          item.tier === "hot" ? "bg-red-500" : item.tier === "warm" ? "bg-amber-500" : "bg-slate-400"
                        }`}
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>

                    {/* Why */}
                    {item.reasons.length > 0 ? (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {item.reasons.map((r, idx) => (
                          <span key={idx} className={`rounded px-2 py-0.5 text-[10px] font-medium ${CATEGORIES[r.category].color}`}>
                            {r.label} +{r.points}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        Sin señales aún. Agrégale teléfono, correo, notas o pásalo al Pipeline para subir su puntaje.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Rules tab */}
        {tab === "rules" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-blue-50 p-3 text-xs text-blue-950">
              <span>
                Cada cambio en las reglas recalcula al instante el <strong>Ranking real</strong> de tus contactos. En reglas nuevas puedes escribir una etiqueta o palabra clave (ej: <em>VIP</em>, <em>Effix</em>).
              </span>
              <button onClick={resetDefaultRules} className="rounded border border-blue-300 bg-white px-2.5 py-1 text-[11px] font-medium text-blue-900 hover:bg-blue-100">
                Restaurar reglas base
              </button>
            </div>

            {(Object.entries(CATEGORIES) as Array<[ScoreCategory, { label: string; color: string }]>).map(([key, cat]) => {
              const catRules = rules.filter((r) => r.category === key);
              const catTotal = catRules.filter((r) => r.active).reduce((s, r) => s + r.points, 0);
              return (
                <div key={key}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className={`rounded px-2 py-0.5 text-xs font-medium ${cat.color}`}>{cat.label}</span>
                      <span className="text-xs text-muted-foreground">{catTotal} pts</span>
                    </div>
                    <button onClick={() => addRule(key)} className="text-xs text-brand hover:underline flex items-center gap-1">
                      <Plus className="h-3 w-3" />
                      Agregar regla por palabra/etiqueta
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {catRules.map((rule) => {
                      const isCustom = inferRuleKey(rule) === "custom_keyword";
                      return (
                        <div key={rule.id} className={`flex flex-wrap items-center gap-2 rounded border bg-white px-3 py-2 ${!rule.active ? "opacity-50" : ""}`}>
                          <input
                            type="checkbox"
                            checked={rule.active}
                            onChange={(e) => updateRule(rule.id, { active: e.target.checked })}
                            className="accent-[var(--accent)]"
                          />
                          <input
                            value={rule.field}
                            onChange={(e) => updateRule(rule.id, { field: e.target.value })}
                            className="flex-1 min-w-[160px] border-0 bg-transparent text-sm focus:outline-none"
                          />
                          {isCustom && (
                            <input
                              value={rule.keyword || ""}
                              onChange={(e) => updateRule(rule.id, { keyword: e.target.value })}
                              placeholder="Palabra/etiqueta..."
                              className="w-36 rounded border px-2 py-1 text-xs focus:border-brand focus:outline-none"
                            />
                          )}
                          <div className="flex items-center gap-1">
                            <TrendingUp className="h-3 w-3 text-brand" />
                            <input
                              type="number"
                              min={0}
                              value={rule.points}
                              onChange={(e) => updateRule(rule.id, { points: Math.max(0, Number(e.target.value) || 0) })}
                              className="w-14 rounded border px-1.5 py-0.5 text-xs text-center focus:border-brand focus:outline-none"
                            />
                            <span className="text-[10px] text-muted-foreground">pts</span>
                          </div>
                          <button onClick={() => removeRule(rule.id)} className="text-muted-foreground hover:text-red-500">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
