"use client";

import { useState, useEffect } from "react";
import { Sparkles, X } from "lucide-react";

const CURRENT_VERSION = "2.8.0";
const UPDATES = [
  {
    version: "2.8.0",
    date: "19 Dic 2026",
    title: "Tarjetas estilo Linktree + Flujos QR/NFC corregidos + MCP para Claude + Ajustes estables",
    highlights: [
      "Tarjetas Digitales: íconos SVG de 6 redes + correo, enlaces agrupados, estilo Sombra dura, fuentes, fondo, video YouTube, botón Google Maps, calendario/embed y vista previa móvil en vivo",
      "QR/NFC ahora sí alimenta el Pipeline real, guarda notas dentro de Contactos y crea tarea automática de seguimiento",
      "Servidor MCP activo en Vercel con 9 herramientas (incluyendo save_meeting_summary para resúmenes de reuniones desde Claude)",
      "Ajustes → IA / APIs, Cuenta y WhatsApp corregidos (switches y apertura inmediata)",
      "Proveedores configurados con 5 estrellas por defecto",
    ],
  },
  {
    version: "2.7.0",
    date: "19 Dic 2026",
    title: "Dashboard & Analytics reales + Cotizador pro + Scoring real + Alerta de reuniones + Prospección al 100%",
    highlights: [
      "Dashboard Ejecutivo y Analytics 100% reales con gráficas en vivo (embudo, temperatura, actividad 7 días, salud comercial, origen y asesores)",
      "Cotizador IA: catálogo de servicios (fijo o por hora), descuento, logo, pie de página, Guardar en Propuestas e Imprimir / PDF limpio",
      "Motor de Scoring real con ranking en vivo y reglas por etiqueta o palabra clave",
      "Meeting Reminders: alerta con sonido y ventana fija que no se cierra sola, con reprogramación rápida",
      "Prospección real sin datos inventados: Social Engagement, Lead Finder B2B, Enriquecimiento, Email Finder y Scout Scraper",
      "Acortador de URL real (/s/codigo) con redirección pública y conteo de clics",
      "Menú despejado: Centro de Ayuda y Auditoría movidos a Ajustes; pantallas demo o inactivas ocultas",
    ],
  },
  {
    version: "2.6.0",
    date: "19 Dic 2026",
    title: "Huella móvil + Eventos/ROI + OCR real + Servidor MCP + Composio ilimitado",
    highlights: [
      "Bloqueo rápido con huella / rostro y PIN de respaldo en cada dispositivo",
      "Eventos / Ferias con cálculo real de CPL y ROI y QR por evento",
      "Escáner OCR real (Tesseract.js) con cámara trasera, duplicados y guardado automático",
      "Servidor MCP propio (/api/mcp) con 8 herramientas reales (sin Bóveda)",
      "Composio: listado real de herramientas MCP + apps personalizadas ilimitadas",
      "Sincronización espejo total (incluye Bóveda) con ícono compacto en el menú",
      "Auditoría de seguridad completada en Vercel (camera=(self) activo)",
    ],
  },
  {
    version: "2.5.0",
    date: "19 Dic 2026",
    title: "Networking IA (Tarjetas, QR y NFC) + Reuniones IA + Composio MCP + Sync",
    highlights: [
      "Tarjetas digitales con foto/logo, colores, página web, vCard y formulario Ley 1581",
      "Códigos QR dinámicos con colores, logo central y descarga PNG, SVG y PDF",
      "Tarjetas NFC con enlaces únicos, conteo de toques y guía para NFC Tools",
      "Selector de país Colombia (+57) por defecto y opción Otro (+)",
      "Grabador de reuniones en vivo con resumen IA dentro de cada contacto",
      "Asistente IA tipo burbuja ahora agenda reuniones en el Calendario",
      "Composio conectado con soporte para claves MCP (ck_) y API v3 (ak_)",
      "Sincronización automática entre PC y celular vía Supabase",
    ],
  },
  {
    version: "2.4.0",
    date: "18 Dic 2026",
    title: "PWA Android/Escritorio + Bandeja estilo Libredesk + Lety.ai",
    highlights: [
      "Instalación como app (PWA) con barra de navegación inferior en celular",
      "Bandeja unificada con SLA, CSAT, macros de 1 clic y Centro de Ayuda",
      "Integración API y webhooks con Lety.ai",
      "Mejoras de diseño móvil en contactos, tareas, notas, propuestas y calendario",
    ],
  },
  { version: "2.3.0", date: "27 Jul 2026", title: "Calendario Mes/Semana/Día + Editor Rico + Reordenar + Mobile", highlights: ["Calendario con 3 vistas: Mes, Semana y Día (timeline por horas)", "Editor de texto enriquecido en Notas, Proyectos y Tareas (negrita, itálica, links, listas, código)", "Reordenar items con ↑↓ en Checklists, Proyectos y Propuestas", "Mobile mejorado: Radar, Scout, Contactos, Compañías, Calendario, Workspace", "Checklists: items con flechas de prioridad", "Propuestas: secciones reordenables"] },
  { version: "2.2.0", date: "27 Jul 2026", title: "Agente IA con acciones + Voz + Google Login + Backup diario", highlights: ["Agente IA ejecuta acciones: crear contactos, tareas, notas, leads por voz o texto", "Input por micrófono (Web Speech API) en el asistente", "Login con Google OAuth — seguridad y acceso protegido", "Backup reminder diario a las 7pm con notificación", "Paginación en todos los módulos (Contactos, Pipeline, Cartera, Inbox, Projects, etc.)", "Etiquetas en contactos con filtro dropdown", "Social Outreach: importar CSV + edición inline", "Agente IA con acceso a TODOS los módulos del CRM", "Documentación actualizada con todas las funcionalidades"] },
  { version: "2.1.0", date: "20 Jul 2026", title: "Suscripciones, Meeting Reminders IA, Cotizador IA", highlights: ["Módulo de suscripciones y pagos recurrentes", "Meeting Reminders con IA (genera mensajes + sugiere timing)", "Cotizador de propuestas con IA", "Menú reorganizado por categorías colapsables", "50+ módulos disponibles"] },
  { version: "2.0.5", date: "20 Jul 2026", title: "Lead Finder B2B, Email Tools, Social Outreach", highlights: ["Localizador de leads con búsqueda IA", "Email Finder + Verificador + Escritor IA + Limpiar listas", "Social Outreach multicanal (LinkedIn/Twitter/Instagram/FB/TikTok)"] },
  { version: "2.0.4", date: "20 Jul 2026", title: "Workspace aislados, Archivos & IA, Focus", highlights: ["Cada workspace tiene datos independientes", "Importar archivos y preguntarle a la IA", "Modo Pomodoro con timer y estadísticas"] },
];

export function UpdateBanner({ compact = false }: { compact?: boolean } = {}) {
  const [hasNew, setHasNew] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const dismissed = localStorage.getItem("localrank_update_dismissed");
    setHasNew(dismissed !== CURRENT_VERSION);
  }, []);

  function openModal() {
    setShowDetails(true);
    setHasNew(false);
    localStorage.setItem("localrank_update_dismissed", CURRENT_VERSION);
  }

  function closeModal() {
    setShowDetails(false);
    setHasNew(false);
    localStorage.setItem("localrank_update_dismissed", CURRENT_VERSION);
  }

  return (
    <>
      {compact && (
        <button
          type="button"
          onClick={openModal}
          className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white transition-colors"
          title={`Novedades v${CURRENT_VERSION}`}
          aria-label={`Ver novedades v${CURRENT_VERSION}`}
        >
          <Sparkles className="h-4 w-4" strokeWidth={1.8} />
          {hasNew && (
            <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-amber-300" />
          )}
        </button>
      )}

      {/* Details modal */}
      {showDetails && (
        <div className="fixed inset-0 z-[70] flex items-start justify-center pt-20 bg-black/30" onClick={closeModal}>
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl mx-4 max-h-[70vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold flex items-center gap-2"><Sparkles className="h-4 w-4 text-brand" />Novedades (v{CURRENT_VERSION})</h3>
              <button onClick={closeModal} className="rounded p-1 hover:bg-gray-100"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-4">
              {UPDATES.map(update => (
                <div key={update.version} className="rounded-lg border p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-brand">v{update.version}</span>
                    <span className="text-[10px] text-muted-foreground">{update.date}</span>
                  </div>
                  <p className="text-xs font-medium mb-2">{update.title}</p>
                  <ul className="space-y-1">
                    {update.highlights.map((h, i) => (
                      <li key={i} className="flex items-start gap-1.5 text-[10px] text-muted-foreground">
                        <span className="text-green-500 shrink-0 mt-0.5">✓</span>{h}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <button onClick={closeModal} className="w-full mt-4 rounded-md bg-brand py-2 text-sm font-medium text-white hover:bg-brand-hover">Entendido</button>
          </div>
        </div>
      )}
    </>
  );
}
