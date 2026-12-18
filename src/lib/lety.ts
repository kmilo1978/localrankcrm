/**
 * Esquema autodescriptivo de herramientas Custom HTTP (snake_case) para Lety.ai.
 * Mismo estándar que la arquitectura verificada de Lety.ai (Custom HTTP Tools / MCP / Webhooks).
 */

export type LetyToolDef = {
  name: string;
  method: "GET" | "POST";
  path: string;
  description: string;
  parameters: Record<string, { type: string; required?: boolean; description: string }>;
};

export const LETY_TOOLS_SCHEMA: LetyToolDef[] = [
  {
    name: "ping",
    method: "GET",
    path: "/api/lety/tools/ping",
    description: "Verifica que LocalRank CRM está en línea y listo para responder a Lety.ai.",
    parameters: {},
  },
  {
    name: "search_contacts",
    method: "POST",
    path: "/api/lety/tools/search_contacts",
    description: "Busca contactos existentes en el CRM por nombre, teléfono o correo electrónico.",
    parameters: {
      query: { type: "string", required: true, description: "Texto a buscar (nombre, email o teléfono)." },
      limit: { type: "number", required: false, description: "Máximo de resultados (1 a 25, por defecto 10)." },
    },
  },
  {
    name: "create_lead",
    method: "POST",
    path: "/api/lety/tools/create_lead",
    description: "Crea un nuevo contacto/lead comercial dentro de LocalRank CRM.",
    parameters: {
      name: { type: "string", required: true, description: "Nombre completo del prospecto." },
      phone: { type: "string", required: false, description: "Teléfono o WhatsApp con indicativo." },
      email: { type: "string", required: false, description: "Correo electrónico del prospecto." },
      company: { type: "string", required: false, description: "Empresa del prospecto." },
      notes: { type: "string", required: false, description: "Resumen de la intención o conversación en Lety.ai." },
    },
  },
  {
    name: "list_help_articles",
    method: "GET",
    path: "/api/lety/tools/list_help_articles",
    description: "Consulta artículos de la Base de Conocimiento del CRM para responder preguntas frecuentes.",
    parameters: {
      query: { type: "string", required: false, description: "Filtro opcional por palabra clave." },
    },
  },
  {
    name: "handoff_to_human",
    method: "POST",
    path: "/api/lety/tools/handoff_to_human",
    description: "Solicita escalamiento de una conversación desde el agente de Lety.ai hacia un asesor humano en el CRM.",
    parameters: {
      contact_name: { type: "string", required: true, description: "Nombre del cliente." },
      contact_phone: { type: "string", required: false, description: "Teléfono o identificador del canal." },
      channel: { type: "string", required: false, description: "whatsapp, instagram, webchat, telegram, etc." },
      reason: { type: "string", required: true, description: "Motivo del escalamiento." },
    },
  },
];

export function buildLetyToolsSchema(baseUrl: string) {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return {
    provider: "localrank-crm",
    integration: "lety.ai",
    version: "1.0.0",
    auth: {
      type: "bearer_or_header",
      headers: ["Authorization: Bearer <LETY_API_TOKEN>", "x-lety-token: <LETY_API_TOKEN>"],
      tenantHeader: "x-organization-id (opcional si se define LETY_ORGANIZATION_ID en .env)",
    },
    webhook: {
      endpoint: `${cleanBase}/api/webhooks/lety`,
      method: "POST",
      secretHeader: "x-lety-secret: <LETY_WEBHOOK_SECRET>",
      events: ["message.received", "lead.created", "handoff.requested", "conversation.resolved"],
    },
    tools: LETY_TOOLS_SCHEMA.map((tool) => ({
      ...tool,
      url: `${cleanBase}${tool.path}`,
    })),
  };
}
