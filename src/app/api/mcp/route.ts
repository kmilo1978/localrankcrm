import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDefaultSyncRow, saveSyncPayload, wsKey } from "@/lib/networking-server";
import { normalizePhoneDigits } from "@/lib/networking-store";

export const dynamic = "force-dynamic";

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function checkMcpAuth(req: NextRequest): boolean {
  const expected = process.env.MCP_API_KEY?.trim();
  const expectedConnector = process.env.MCP_CONNECTOR_KEY?.trim();
  if (!expected && !expectedConnector) return false;

  const matchesAny = (candidate: string) => {
    if (!candidate) return false;
    if (expected && safeEqual(candidate, expected)) return true;
    if (expectedConnector && safeEqual(candidate, expectedConnector)) return true;
    return false;
  };

  const headerKey = req.headers.get("x-mcp-api-key")?.trim();
  if (headerKey && matchesAny(headerKey)) return true;

  const auth = req.headers.get("authorization")?.trim() || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    const token = auth.slice(7).trim();
    if (token && matchesAny(token)) return true;
  }

  // Fallback for claude.ai custom connectors (no custom header field in UI)
  const queryKey = req.nextUrl.searchParams.get("key")?.trim();
  if (queryKey && matchesAny(queryKey)) return true;

  return false;
}

function readKey<T>(payload: Record<string, unknown>, key: string, fallback: T): T {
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

function writeKey<T>(payload: Record<string, unknown>, key: string, value: T) {
  payload[wsKey(key)] = value;
}

const MCP_TOOLS = [
  {
    name: "search_contacts",
    description: "Busca contactos del CRM por nombre, empresa, teléfono o correo. No incluye la Bóveda.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "Texto a buscar (opcional)" } },
    },
  },
  {
    name: "create_contact",
    description: "Crea un nuevo contacto en el CRM (o actualiza uno existente si coincide teléfono o correo).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        phone: { type: "string" },
        email: { type: "string" },
        company: { type: "string" },
        role: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
      },
      required: ["name"],
    },
  },
  {
    name: "get_pipeline",
    description: "Obtiene las etapas y leads actuales del pipeline comercial.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "create_lead",
    description: "Agrega un nuevo lead/oportunidad a la primera etapa del pipeline.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        company: { type: "string" },
        value: { type: "string" },
      },
      required: ["name"],
    },
  },
  {
    name: "create_task",
    description: "Crea una nueva tarea pendiente en el CRM.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        priority: { type: "string", enum: ["alta", "media", "baja"] },
        dueDate: { type: "string", description: "YYYY-MM-DD" },
      },
      required: ["title"],
    },
  },
  {
    name: "create_note",
    description: "Crea una nota en el módulo de Notas del CRM.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        content: { type: "string" },
      },
      required: ["title", "content"],
    },
  },
  {
    name: "create_reminder",
    description: "Crea un recordatorio en el CRM.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        description: { type: "string" },
        dateTime: { type: "string", description: "YYYY-MM-DDTHH:mm" },
      },
      required: ["title"],
    },
  },
  {
    name: "get_networking_report",
    description: "Resumen real de tarjetas digitales, códigos QR dinámicos, tarjetas NFC, eventos y ROI.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "save_meeting_summary",
    description: "Guarda el resumen de una reunión (por ejemplo leído desde el correo en Claude) directamente dentro de la ficha del contacto y en Notas. Si el contacto no existe, lo crea.",
    inputSchema: {
      type: "object",
      properties: {
        contactName: { type: "string", description: "Nombre del contacto o empresa" },
        contactEmail: { type: "string", description: "Correo del contacto (opcional, ayuda a evitar duplicados)" },
        meetingTitle: { type: "string", description: "Título de la reunión (opcional)" },
        summary: { type: "string", description: "Resumen completo de la reunión" },
        date: { type: "string", description: "Fecha YYYY-MM-DD (opcional)" },
        nextSteps: { type: "array", items: { type: "string" }, description: "Acuerdos o próximos pasos (opcional)" },
        createTasks: { type: "boolean", description: "Si es true, crea tareas por cada próximo paso" },
      },
      required: ["contactName", "summary"],
    },
  },
  {
    name: "list_developments",
    description: "Lista los desarrollos e ideas guardados en la sección Desarrollos del CRM (escala, categoría, avance %, notas y siguiente paso).",
    inputSchema: {
      type: "object",
      properties: {
        scale: { type: "string", enum: ["focus", "queue", "parking", "done"], description: "Filtrar por escala (opcional)" },
        query: { type: "string", description: "Texto para buscar por nombre, categoría o etiqueta (opcional)" },
      },
    },
  },
  {
    name: "save_development_idea",
    description: "Guarda una idea nueva o proyecto en Desarrollos (por defecto en 3ª escala · Estacionamiento para no distraer el foco actual).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Nombre corto de la idea o desarrollo" },
        description: { type: "string", description: "De qué se trata (opcional)" },
        category: { type: "string", description: "Categoría: CRM & Ventas, Prospección, Networking & Ferias, Legal, Diseño, IA & Automatización, Marketing & SEO, Producto Digital, etc. (opcional)" },
        scale: { type: "string", enum: ["focus", "queue", "parking"], description: "Escala (por defecto: parking)" },
        kind: { type: "string", enum: ["internal", "commercial", "both"], description: "Tipo (por defecto: both)" },
        tags: { type: "array", items: { type: "string" }, description: "Etiquetas opcionales" },
        tools: { type: "array", items: { type: "string" }, description: "Programas o herramientas opcionales" },
        notes: { type: "string", description: "Notas adicionales opcionales" },
      },
      required: ["name"],
    },
  },
  {
    name: "add_development_feature",
    description: "Agrega una característica, mejora o nota a un desarrollo existente. Por defecto la guarda en el checklist 'Cosas que quiero hacer' (wishlist) para no alterar el % de avance actual.",
    inputSchema: {
      type: "object",
      properties: {
        developmentName: { type: "string", description: "Nombre (o parte del nombre) del desarrollo existente" },
        feature: { type: "string", description: "Característica, tarea o mejora a agregar" },
        targetList: { type: "string", enum: ["wishlist", "actions"], description: "'wishlist' (ideas futuras, por defecto) o 'actions' (checklist principal que mueve el %)" },
        note: { type: "string", description: "Nota extra opcional para guardar en el desarrollo" },
      },
      required: ["developmentName", "feature"],
    },
  },
];

async function runTool(name: string, args: Record<string, unknown>) {
  const sync = await getDefaultSyncRow();
  if (!sync) throw new Error("Base de datos Supabase no disponible.");
  const payload = sync.payload;
  const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const today = new Date().toISOString().split("T")[0]!;

  switch (name) {
    case "search_contacts": {
      const q = String(args.query || "").trim().toLowerCase();
      const contacts = readKey<Array<Record<string, unknown>>>(payload, "contacts", []);
      const matches = q
        ? contacts.filter((c) =>
            [c.name, c.company, c.email, c.phone]
              .map((v) => String(v || "").toLowerCase())
              .some((s) => s.includes(q))
          )
        : contacts;
      return {
        total: matches.length,
        contacts: matches.slice(0, 30).map((c) => ({
          id: c.id,
          name: c.name,
          company: c.company || "",
          phone: c.phone || "",
          email: c.email || "",
          role: c.role || "",
          tags: c.tags || [],
        })),
      };
    }

    case "create_contact": {
      const cName = String(args.name || "").trim();
      if (!cName) throw new Error("El nombre es obligatorio.");
      const phone = String(args.phone || "").trim();
      const email = String(args.email || "").trim();
      const company = String(args.company || "").trim();
      const role = String(args.role || "").trim();
      const tags = Array.isArray(args.tags) ? args.tags.map(String) : ["MCP"];
      const contacts = readKey<Array<Record<string, unknown>>>(payload, "contacts", []);
      const normEmail = email.toLowerCase();
      const normPhone = normalizePhoneDigits(phone);

      const existing = contacts.find((c) => {
        const em = normEmail && String(c.email || "").trim().toLowerCase() === normEmail;
        const ph = normPhone.length >= 7 && normalizePhoneDigits(String(c.phone || "")) === normPhone;
        return em || ph;
      });

      if (existing) {
        const updated = contacts.map((c) =>
          c.id === existing.id
            ? {
                ...c,
                company: c.company || company,
                phone: c.phone || phone,
                email: c.email || email,
                role: c.role || role,
              }
            : c
        );
        writeKey(payload, "contacts", updated);
        await saveSyncPayload(sync.orgId, payload, "mcp");
        return { ok: true, updatedExisting: true, id: existing.id, name: existing.name };
      }

      const id = newId();
      writeKey(payload, "contacts", [
        {
          id,
          name: cName,
          phone,
          email,
          company,
          role,
          image: "",
          archived: false,
          tags,
          createdAt: today,
          customFields: [],
          notes: [],
          reminders: [],
        },
        ...contacts,
      ]);
      await saveSyncPayload(sync.orgId, payload, "mcp");
      return { ok: true, updatedExisting: false, id, name: cName };
    }

    case "get_pipeline": {
      const stages = readKey<Array<Record<string, unknown>>>(payload, "pipeline_stages", []);
      const leads = readKey<Array<Record<string, unknown>>>(payload, "pipeline_leads", []);
      return {
        stages: stages.map((s) => ({ id: s.id, name: s.name })),
        totalLeads: leads.length,
        leads: leads.slice(0, 40),
      };
    }

    case "create_lead": {
      const lName = String(args.name || "").trim();
      if (!lName) throw new Error("El nombre del lead es obligatorio.");
      const stages = readKey<Array<{ id: string }>>(payload, "pipeline_stages", []);
      const leads = readKey<Array<Record<string, unknown>>>(payload, "pipeline_leads", []);
      const id = newId();
      const lead = {
        id,
        name: lName,
        company: String(args.company || "").trim(),
        value: String(args.value || "$0"),
        stageId: stages[0]?.id || "new",
        source: "mcp",
        createdAt: today,
      };
      writeKey(payload, "pipeline_leads", [lead, ...leads]);
      await saveSyncPayload(sync.orgId, payload, "mcp");
      return { ok: true, lead };
    }

    case "create_task": {
      const title = String(args.title || "").trim();
      if (!title) throw new Error("El título de la tarea es obligatorio.");
      const tasks = readKey<Array<Record<string, unknown>>>(payload, "tasks", []);
      const id = newId();
      const task = {
        id,
        title,
        priority: String(args.priority || "media"),
        status: "pending",
        dueDate: String(args.dueDate || ""),
        done: false,
        createdAt: today,
      };
      writeKey(payload, "tasks", [task, ...tasks]);
      await saveSyncPayload(sync.orgId, payload, "mcp");
      return { ok: true, task };
    }

    case "create_note": {
      const title = String(args.title || "").trim();
      const content = String(args.content || "").trim();
      if (!title || !content) throw new Error("Título y contenido son obligatorios.");
      const notes = readKey<Array<Record<string, unknown>>>(payload, "notes", []);
      const id = newId();
      const note = {
        id,
        title,
        content,
        pinned: false,
        tags: ["MCP"],
        createdAt: today,
      };
      writeKey(payload, "notes", [note, ...notes]);
      await saveSyncPayload(sync.orgId, payload, "mcp");
      return { ok: true, note };
    }

    case "create_reminder": {
      const title = String(args.title || "").trim();
      if (!title) throw new Error("El título del recordatorio es obligatorio.");
      const reminders = readKey<Array<Record<string, unknown>>>(payload, "reminders_v2", []);
      const id = newId();
      const rem = {
        id,
        title,
        description: String(args.description || ""),
        dateTime: String(args.dateTime || new Date(Date.now() + 3600_000).toISOString().slice(0, 16)),
        active: true,
        dismissed: false,
      };
      writeKey(payload, "reminders_v2", [rem, ...reminders]);
      await saveSyncPayload(sync.orgId, payload, "mcp");
      return { ok: true, reminder: rem };
    }

    case "get_networking_report": {
      const cards = readKey<Array<Record<string, unknown>>>(payload, "digital_cards", []);
      const qrs = readKey<Array<Record<string, unknown>>>(payload, "dynamic_qr_codes", []);
      const nfcs = readKey<Array<Record<string, unknown>>>(payload, "nfc_cards", []);
      const events = readKey<Array<Record<string, unknown>>>(payload, "networking_events", []);
      const caps = readKey<Array<Record<string, unknown>>>(payload, "networking_captures", []);
      return {
        cards: cards.length,
        qrs: qrs.length,
        nfcCards: nfcs.length,
        events: events.length,
        captures: caps.length,
        totalViews: cards.reduce((s, c) => s + (Number(c.views) || 0), 0),
        totalQrScans: qrs.reduce((s, q) => s + (Number(q.scans) || 0), 0),
        totalNfcTaps: nfcs.reduce((s, n) => s + (Number(n.taps) || 0), 0),
        eventSummary: events.map((e) => {
          const budget = Number(e.budget) || 0;
          const revenue = Number(e.revenue) || 0;
          return {
            name: e.name,
            status: e.status,
            budget,
            revenue,
            roiPct: budget > 0 ? Math.round(((revenue - budget) / budget) * 100) : null,
          };
        }),
      };
    }

    case "save_meeting_summary": {
      const contactName = String(args.contactName || "").trim();
      const contactEmail = String(args.contactEmail || "").trim();
      const summary = String(args.summary || "").trim();
      if (!contactName || !summary) {
        throw new Error("contactName y summary son obligatorios.");
      }
      const meetingDate = String(args.date || today).trim() || today;
      const meetingTitle = String(args.meetingTitle || `Reunión con ${contactName}`).trim();
      const nextSteps = Array.isArray(args.nextSteps)
        ? args.nextSteps.map((s) => String(s).trim()).filter(Boolean)
        : [];
      const shouldCreateTasks = Boolean(args.createTasks);

      const formattedBody = [
        `📋 ${meetingTitle} (${meetingDate})`,
        "",
        summary,
        ...(nextSteps.length > 0 ? ["", "Próximos pasos:", ...nextSteps.map((s) => `• ${s}`)] : []),
      ].join("\n");

      // 1. Find or create contact and attach note directly inside contact.notes
      const contacts = readKey<Array<Record<string, unknown>>>(payload, "contacts", []);
      const qName = contactName.toLowerCase();
      const qEmail = contactEmail.toLowerCase();
      const existing = contacts.find((c) => {
        const nameMatch = String(c.name || "").trim().toLowerCase() === qName;
        const emailMatch = qEmail && String(c.email || "").trim().toLowerCase() === qEmail;
        return emailMatch || nameMatch;
      });

      const noteEntry = { id: newId(), content: formattedBody, createdAt: meetingDate };
      let targetContactId = "";
      let createdContact = false;

      if (existing) {
        targetContactId = String(existing.id || "");
        const prevNotes = Array.isArray(existing.notes) ? existing.notes : [];
        existing.notes = [noteEntry, ...prevNotes];
        writeKey(payload, "contacts", contacts);
      } else {
        targetContactId = newId();
        createdContact = true;
        const newContact = {
          id: targetContactId,
          name: contactName,
          phone: "",
          email: contactEmail,
          company: "",
          role: "",
          image: "",
          archived: false,
          tags: ["Reunión", "MCP"],
          createdAt: meetingDate,
          customFields: [],
          notes: [noteEntry],
          reminders: [],
        };
        writeKey(payload, "contacts", [newContact, ...contacts]);
      }

      // 2. Also add to global Notes module so it appears in search and Notas
      const notes = readKey<Array<Record<string, unknown>>>(payload, "notes", []);
      notes.unshift({
        id: newId(),
        title: `${meetingTitle} — ${contactName}`,
        content: formattedBody,
        tags: ["Reunión", "Claude MCP"],
        pinned: false,
        createdAt: meetingDate,
      });
      writeKey(payload, "notes", notes);

      // 3. Optionally create tasks from nextSteps
      let createdTasks = 0;
      if (shouldCreateTasks && nextSteps.length > 0) {
        const tasks = readKey<Array<Record<string, unknown>>>(payload, "tasks", []);
        for (const step of nextSteps) {
          tasks.unshift({
            id: newId(),
            title: `${contactName}: ${step}`,
            status: "pending",
            done: false,
            priority: "media",
            dueDate: meetingDate,
            assignee: "",
            createdAt: meetingDate,
          });
          createdTasks += 1;
        }
        writeKey(payload, "tasks", tasks);
      }

      await saveSyncPayload(sync.orgId, payload, "mcp-meeting-summary");

      return {
        saved: true,
        contactId: targetContactId,
        contactName,
        createdContact,
        createdTasks,
        message: createdContact
          ? `Contacto "${contactName}" creado y resumen guardado en su ficha y en Notas.`
          : `Resumen guardado dentro de la ficha de "${contactName}" y en Notas.`,
      };
    }

    case "list_developments": {
      const q = String(args.query || "").trim().toLowerCase();
      const scaleFilter = String(args.scale || "").trim();
      const devs = readKey<Array<Record<string, unknown>>>(payload, "developments_v1", []);
      const filtered = devs.filter((d) => {
        if (scaleFilter && String(d.scale || "") !== scaleFilter) return false;
        if (!q) return true;
        const hay = [
          d.name,
          d.description,
          d.category,
          ...(Array.isArray(d.tags) ? d.tags : []),
        ]
          .map((v) => String(v || "").toLowerCase())
          .join(" ");
        return hay.includes(q);
      });
      return {
        total: filtered.length,
        developments: filtered.slice(0, 40).map((d) => {
          const actions = Array.isArray(d.actions) ? (d.actions as Array<{ done?: boolean; title?: string }>) : [];
          const doneCount = actions.filter((a) => a.done).length;
          const progress = d.scale === "done" ? 100 : actions.length > 0 ? Math.round((doneCount / actions.length) * 100) : 0;
          return {
            id: d.id,
            name: d.name,
            scale: d.scale,
            category: d.category,
            kind: d.kind,
            progress,
            whereILeftOff: d.whereILeftOff || "",
            nextAction: actions.find((a) => !a.done)?.title || null,
            wishlistCount: Array.isArray(d.wishlist) ? d.wishlist.length : 0,
            tags: d.tags || [],
          };
        }),
      };
    }

    case "save_development_idea": {
      const nameVal = String(args.name || "").trim();
      if (!nameVal) throw new Error("name es obligatorio.");
      const now = new Date().toISOString();
      const scaleVal = (["focus", "queue", "parking"].includes(String(args.scale)) ? String(args.scale) : "parking") as "focus" | "queue" | "parking";
      const kindVal = (["internal", "commercial", "both"].includes(String(args.kind)) ? String(args.kind) : "both") as "internal" | "commercial" | "both";
      const devs = readKey<Array<Record<string, unknown>>>(payload, "developments_v1", []);
      const newDev = {
        id: `dev_${newId()}`,
        name: nameVal,
        description: String(args.description || "").trim(),
        category: String(args.category || "Sin categoría").trim() || "Sin categoría",
        tags: Array.isArray(args.tags) ? args.tags.map((t) => String(t).trim()).filter(Boolean) : ["mcp"],
        webUrl: "",
        githubUrl: "",
        tools: Array.isArray(args.tools) ? args.tools.map((t) => String(t).trim()).filter(Boolean) : [],
        toolsToImplement: [],
        extraLinks: [],
        notes: String(args.notes || "").trim(),
        docs: [],
        wishlist: [],
        scale: scaleVal,
        kind: kindVal,
        showOnDashboard: scaleVal === "focus",
        whereILeftOff: "",
        actions: [],
        reminders: [],
        potentialScore: 3,
        internalScore: 3,
        easeScore: 3,
        lastTouchedAt: now,
        createdAt: now,
        updatedAt: now,
      };
      writeKey(payload, "developments_v1", [newDev, ...devs]);
      await saveSyncPayload(sync.orgId, payload, "mcp-save-development");
      return {
        saved: true,
        developmentId: newDev.id,
        name: newDev.name,
        scale: newDev.scale,
        category: newDev.category,
        message: `Idea "${newDev.name}" guardada en Desarrollos (${newDev.scale === "parking" ? "Estacionamiento" : newDev.scale}).`,
      };
    }

    case "add_development_feature": {
      const devQuery = String(args.developmentName || "").trim().toLowerCase();
      const feature = String(args.feature || "").trim();
      if (!devQuery || !feature) {
        throw new Error("developmentName y feature son obligatorios.");
      }
      const targetList = String(args.targetList) === "actions" ? "actions" : "wishlist";
      const extraNote = String(args.note || "").trim();
      const devs = readKey<Array<Record<string, unknown>>>(payload, "developments_v1", []);
      const found = devs.find((d) => String(d.name || "").toLowerCase().includes(devQuery));
      if (!found) {
        throw new Error(`No encontré ningún desarrollo que coincida con "${args.developmentName}".`);
      }
      const now = new Date().toISOString();
      const entry = { id: `${targetList === "actions" ? "act" : "wish"}_${newId()}`, title: feature, done: false };
      const prevList = Array.isArray(found[targetList]) ? (found[targetList] as Array<Record<string, unknown>>) : [];
      found[targetList] = [...prevList, entry];
      if (extraNote) {
        const prevNotes = String(found.notes || "").trim();
        found.notes = prevNotes ? `${prevNotes}\n\n[${today}] ${extraNote}` : `[${today}] ${extraNote}`;
      }
      found.lastTouchedAt = now;
      found.updatedAt = now;
      writeKey(payload, "developments_v1", devs);
      await saveSyncPayload(sync.orgId, payload, "mcp-add-dev-feature");
      return {
        saved: true,
        developmentId: found.id,
        developmentName: found.name,
        targetList,
        feature,
        message: `Agregado "${feature}" a ${targetList === "actions" ? "Acciones" : "Cosas que quiero hacer"} en "${found.name}".`,
      };
    }

    default:
      throw new Error(`Herramienta MCP no reconocida: ${name}`);
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    name: "localrank-crm-mcp",
    version: "1.0.0",
    configured: Boolean(process.env.MCP_API_KEY?.trim() || process.env.MCP_CONNECTOR_KEY?.trim()),
    protocol: "JSON-RPC 2.0 (MCP)",
    authHeader: "x-mcp-api-key (o Authorization: Bearer)",
    toolsCount: MCP_TOOLS.length,
    vaultProtected: true,
  });
}

export async function POST(req: NextRequest) {
  if (!process.env.MCP_API_KEY?.trim() && !process.env.MCP_CONNECTOR_KEY?.trim()) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32001, message: "Configura MCP_API_KEY en Vercel o .env para activar el Servidor MCP." },
      },
      { status: 503 }
    );
  }

  if (!checkMcpAuth(req)) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32002, message: "Clave MCP inválida o ausente (usa x-mcp-api-key)." },
      },
      { status: 401 }
    );
  }

  const body = (await req.json().catch(() => null)) as {
    id?: string | number | null;
    method?: string;
    params?: Record<string, unknown>;
  } | null;

  if (!body?.method) {
    return NextResponse.json(
      { jsonrpc: "2.0", id: body?.id ?? null, error: { code: -32600, message: "Petición JSON-RPC inválida." } },
      { status: 400 }
    );
  }

  const id = body.id ?? 1;

  if (body.method === "initialize") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "localrank-crm-mcp", version: "1.0.0" },
      },
    });
  }

  if (body.method === "tools/list") {
    return NextResponse.json({
      jsonrpc: "2.0",
      id,
      result: { tools: MCP_TOOLS },
    });
  }

  if (body.method === "tools/call") {
    const toolName = String(body.params?.name || "");
    const args = (body.params?.arguments as Record<string, unknown>) || {};
    try {
      const data = await runTool(toolName, args);
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        },
      });
    } catch (err) {
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          isError: true,
          content: [
            { type: "text", text: err instanceof Error ? err.message : "Error ejecutando herramienta." },
          ],
        },
      });
    }
  }

  return NextResponse.json({
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Método no soportado: ${body.method}` },
  });
}
