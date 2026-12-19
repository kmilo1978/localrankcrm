# ROADMAP — LocalRank CRM

## Completado recientemente (2026-12)
- [x] PWA para Android y escritorio (`manifest`, `sw.js`, `offline.html`, barra inferior móvil)
- [x] Login con email/password y Google OAuth (Better Auth)
- [x] Despliegue en Vercel (`https://localrankcrm-livid.vercel.app`)
- [x] Sincronización automática en la nube con Supabase (`crm_sync_snapshot`)
- [x] Conector real de Composio (soporte MCP `ck_...` y API REST v3 `ak_...`)
- [x] Bandeja unificada estilo Libredesk (SLA, CSAT, macros, Centro de Ayuda, Lead Routing)
- [x] Integración API + webhook con Lety.ai
- [x] Networking IA (MVP): Tarjetas digitales, QR dinámicos con logo y colores, Tarjetas NFC, vCard y captura con Ley 1581
- [x] Selector de país **Colombia (`+57`)** por defecto con otros indicativos y opción **Otro (+)**
- [x] Grabador de reuniones en vivo con resumen IA dentro de cada contacto
- [x] Asistente IA tipo burbuja con creación de contactos, tareas, recordatorios y reserva de reuniones en Calendario
- [x] Bloqueo rápido con huella / rostro (WebAuthn por dispositivo + PIN de respaldo)
- [x] Módulo de Eventos / Ferias + campañas UTM + cálculo de CPL y ROI
- [x] Escáner OCR real de tarjetas de papel (Tesseract.js en navegador) conectado a Contactos, Pipeline, duplicados y Eventos
- [x] Dashboard Ejecutivo y Analytics 100% reales con gráficas SVG en vivo (embudo, temperatura, actividad, salud comercial, origen y asesores)
- [x] Cotizador de Propuestas IA con logo, pie de página, catálogo de servicios/horas, descuento, Guardar en Propuestas y PDF limpio
- [x] Motor de Scoring real con ranking en vivo por contacto usando Contactos, Pipeline y Propuestas
- [x] Meeting Reminders con alerta sonora y popup fijo (reprogramación rápida + fecha/hora exacta)
- [x] Prospección corregida sin datos demo (`Social Engagement`, `Lead Finder B2B`, `Enriquecimiento`, `Email Finder`, `Scout Scraper`)
- [x] Acortador de URL con redirección pública real (`/s/[code]`) y conteo de clics en Supabase
- [x] Menú principal reorganizado (*Centro de Ayuda* y *Auditoría* en Ajustes; módulos demo/inactivos fuera de la vista diaria)
- [x] Tarjetas Digitales estilo Linktree (íconos SVG de redes, enlaces agrupados, estilo Sombra dura, fuentes, fondo, video YouTube, botón Google Maps, calendario/embed seguro y vista previa móvil en vivo)
- [x] Flujos QR/NFC conectados al Pipeline real (`leads`), notas de Contactos y tarea automática de seguimiento
- [x] Servidor MCP activo en producción (`MCP_API_KEY`, 9 herramientas incluyendo `save_meeting_summary` y soporte `?key=` para `claude.ai`)
- [x] Auditoría de Ajustes (`IA / APIs`, `Cuenta`, `WhatsApp`) sin errores de carga y Proveedores con 5 estrellas por defecto

## Pendiente para próximas sesiones

### Seguridad y acceso móvil
- [ ] Limpiar variable duplicada `ALLOW_SIGNU` en Vercel (opcional)

### Canales e integraciones
- [ ] Canales extra en Bandeja (Email real IMAP/SMTP, Instagram, Facebook, LinkedIn, etc.)
- [ ] Ejecutar migración `drizzle/0002_support_desk.sql` en Supabase (opcional, para soporte multi-agente desde BD)
- [ ] Configurar credenciales de producción de Lety.ai y WhatsApp Meta Cloud API (cuando aplique)
- [x] Servidor MCP propio protegido (`/api/mcp`, 8 herramientas reales con `MCP_API_KEY`, Bóveda excluida)
- [x] Selector de conexiones Composio (12 rápidas + apps personalizadas ilimitadas) y listado real de herramientas MCP
- [x] Sincronización espejo total (incluye Bóveda y proveedores IA) con ícono compacto de nube en cabecera del menú
- [x] Auditoría de producción y seguridad en Vercel (`camera=(self)`, `401` en `/api/sync`, `0` secretos en repo)
- [ ] Auditar `lynqu-ai-toolkit` (opcional, referencia de skills)

### Proyectos (mejoras avanzadas)
- [ ] Permisos granulares por proyecto (quien puede ver/editar/solo leer)
- [ ] Asignar responsable por tarea individual
- [ ] Campos personalizados (custom fields) por proyecto
- [ ] Historial de cambios con aprobacion (quien hizo que)
- [ ] Comentarios en tareas individuales
- [ ] Dependencias entre tareas (tarea B depende de A)
- [ ] Vista Gantt / timeline

---
Actualizado: 2026-12-19
Contacto: localrankmedellin@gmail.com
