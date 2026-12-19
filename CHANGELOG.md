# Changelog

Todos los cambios notables de este proyecto se documentan aquí.

---

## [2026-12-19] — v2.8.0

### Agregado y mejorado
- **Tarjetas Digitales estilo Linktree** (`/networking`, `/c/[slug]`, `src/components/digital-card-preview.tsx`, `src/components/social-icon-row.tsx`):
  - **6 redes sociales con íconos SVG reales** (Instagram, TikTok, LinkedIn, Facebook, X, YouTube y correo).
  - **Enlaces personalizados ilimitados** con agrupación por sección y opción de destacar (`★`).
  - **Diseño de botones y marca:** estilos *Sólido*, *Sombra dura (Pistakio)*, *Contorno* y *Cristal*; formas *Cuadrada*, *Suave* y *Píldora*; tipografías (*Moderna*, *Elegante*, *Técnica*) e imagen de fondo opcional.
  - **Multimedia y agenda:** video de YouTube incrustado, botón dedicado **Cómo llegar (Google Maps)** y calendario/embed seguro (`<iframe>` o URL `https://`).
  - **Vista previa móvil en vivo** dentro del editor y alineación total de campos en la API pública `/api/networking/cards/[slug]`.
- **Servidor MCP ampliado** (`/api/mcp`):
  - Nueva herramienta **`save_meeting_summary`** para guardar resúmenes de reuniones desde Claude directo en la ficha del contacto, en **Notas** y opcionalmente como **Tareas**.
  - Soporte **`?key=`** y `MCP_CONNECTOR_KEY` (además de `x-mcp-api-key`) para conectores personalizados en `claude.ai`.
  - `MCP_API_KEY` configurada y verificada en Vercel (9 herramientas activas, Bóveda bloqueada).
- **Proveedores a 5 estrellas** (`/suppliers`): nuevos proveedores nacen con 5 estrellas por defecto y migración automática única para los existentes.

### Corregido
- **Flujos de captura QR/NFC** (`src/lib/networking-server.ts`): los leads ahora se guardan en el **Pipeline real (`leads`)**, las notas en el formato de arreglo de **Contactos** y se crea automáticamente una **tarea de seguimiento** de prioridad alta.
- **Ajustes sin errores de carga** (`ai-providers`, `account`, `whatsapp`): corregida lectura temprana de `localStorage`, agregado botón **Configurar / Ocultar** en cada proveedor de IA y actualización inmediata al cambiar PIN o programación de backup.

---

## [2026-12-19] — v2.7.0

### Agregado y mejorado
- **Dashboard Ejecutivo 100% real** (`/dashboard`): Reemplazados los datos demo por gráficas SVG en vivo (embudo del Pipeline por etapa y monto, anillo de temperatura de leads, actividad de los últimos 7 días, 3 medidores de salud comercial, top oportunidades, etiquetas y próximas reuniones).
- **Analytics Real** (`/analytics`): Cálculos en vivo desde Contactos, Pipeline, Cartera, QR/NFC y Social, origen de leads, rendimiento por asesor y exportación CSV.
- **Cotizador de Propuestas IA** (`/ai-quoter`): Catálogo reutilizable de servicios (precio fijo o por hora), descuento porcentual, logo de empresa, pie de página, moneda (COP/USD/EUR), botón **Guardar en Propuestas** y **Imprimir / PDF limpio**.
- **Motor de Scoring Real** (`/scoring`): Ranking en vivo usando tus contactos, Pipeline y Propuestas con desglose exacto de puntos y reglas personalizables por etiqueta/palabra clave.
- **Meeting Reminders con alerta sonora y popup fijo** (`src/components/meeting-reminder-popup.tsx`): Sonido repetitivo (con silenciar), ventana persistente que no se cierra sola, reprogramación rápida (`+5m`, `+10m`, `+30m`, `+1h`, `Mañana`, fecha/hora exacta) y botón **Probar alerta**.
- **Prospección 100% funcional (sin datos falsos)**:
  - **Social Engagement** (`/social`): Registro real de interacciones, contadores por red y envío a Contactos.
  - **Lead Finder B2B** (`/lead-finder`): Búsqueda en tu base real (Contactos, Prospección, Proveedores y LinkedIn) + búsquedas reales externas (LinkedIn X-Ray, Google Maps) y mensajes con IA.
  - **Enriquecimiento** (`/enrichment`): Combinaciones de correo, validación de indicativo + enlace `wa.me`, enlaces reales de investigación (LinkedIn, BuiltWith, PageSpeed, Meta Ad Library, WHOIS) y análisis con IA.
  - **Email Finder** (`/email-finder`): Redactor conectado a IA real.
  - **Scout Scraper** (`/scout`): Sin datos aleatorios demo; genera enlaces reales de perfil y guarda correctamente en el workspace activo.
- **Acortador de URL real** (`/s/[code]`): Redirección pública `302` con conteo real de clics en Supabase (excluida de auth en `middleware.ts`).

### Limpieza de menú y UX
- **Reorganización de navegación**: *Centro de Ayuda* y *Auditoría* movidos a **Ajustes**. *Macros & Respuestas*, *Chat interno*, *Archivos & IA*, *Laboratorio* y *Atajos* ocultos del menú (archivos intactos).
- **Consolidación IA**: *IA & Automatización* (`/ai-hub`), *Constructor IA* (`/ai-builder`) y *Flows* (`/flows`) retirados del menú con avisos honestos; *Automatizaciones*, *Secuencias* y *Scheduler* limpios sin contadores ni logs falsos.

---

## [2026-12-19] — v2.6.0

### Agregado
- **Bloqueo rápido con huella / rostro** (`src/components/biometric-lock.tsx`): Autenticación biométrica por dispositivo (Android Chrome, Windows Hello, Touch ID) con PIN de respaldo opcional desde *Ajustes → Cuenta*.
- **Eventos / Ferias + ROI** (`/networking`): Registro de eventos con inversión, ventas, cierres, cálculo real de **CPL** y **ROI %**, y botón **«Crear QR del evento»**.
- **Escáner OCR real** (`/ocr`, `Tesseract.js`): Reemplaza el OCR simulado por lectura real en español/inglés con cámara trasera (`camera=(self)`), detección de duplicados, vínculo a Eventos, **guardado automático** opcional y accesos directos desde *Tarjetas y QR* y *Contactos*.
- **Servidor MCP propio** (`/api/mcp`): 8 herramientas reales (`search_contacts`, `create_contact`, `get_pipeline`, `create_lead`, `create_task`, `create_note`, `create_reminder`, `get_networking_report`) protegidas con `MCP_API_KEY` y sin acceso a la Bóveda.
- **Composio Connect + selector ilimitado**: Listado real de herramientas MCP (`tools/list`), selector visual de 12 apps y campo **«+ Agregar otra app»** para cualquiera de los ~900 servicios de Composio, sincronizado entre PC y celular.
- **Asistente IA ampliado**: Lectura en vivo de Tarjetas, QR, NFC, Eventos y ROI, y navegación a todas las pantallas del CRM excepto la Bóveda.

### Corregido y mejorado
- **Sincronización espejo total** (`src/components/cloud-sync.tsx`, `/api/sync`): Incluye **Bóveda** y proveedores IA (protegidos por sesión), revisa cambios cada 15s y al volver a la pestaña, y usa comparación exacta de timestamp (`!==`).
- **Menú lateral limpio**: **Nube Sincronizada** movida a un ícono compacto de nube junto al botón de tema claro/oscuro.
- **Auditoría de seguridad en producción**: Corregido `Permissions-Policy` (`camera=(self)`) para permitir la cámara OCR en móvil. Verificados `401` en `/api/sync`, `503` en `/api/mcp` sin clave, encabezados HTTPS y 0 secretos en el repositorio.

---

## [2026-12-19] — v2.5.0

### Agregado
- **Networking IA: Tarjetas digitales, QR dinámicos y NFC** (`/networking`, `/c/[slug]`, `/q/[code]`, `/n/[code]`):
  - Tarjetas digitales personalizables (4 plantillas, paletas de colores, foto de perfil `500×500 px`, logo `400×160 px`, sitio web, servicios, agenda y redes sociales).
  - Indicativo de país **Colombia (`+57`) por defecto** con selector de países y opción **Otro (+)** (`src/components/phone-code-input.tsx`).
  - Tarjeta pública móvil con **código QR** y formulario **«Deja tus datos»** (con campo sitio web y autorización **Ley 1581 de 2012**) visibles por defecto, más descarga de contacto **vCard (.vcf)**.
  - **Códigos QR dinámicos** con destino editable sin reimprimir, **Página web / Landing**, colores de QR y fondo, **imagen/logo central** (`300×300 px`, corrección alta automática) y descarga en **PNG, SVG y PDF**.
  - **Tarjetas NFC** con enlaces únicos `/n/[code]`, conteo separado de toques y leads, botón activar/pausar y guía de grabación con **NFC Tools**.
  - Captura automática de prospectos hacia **Contactos** y **Pipeline** con detección de duplicados por correo/teléfono.
- **Grabador de reuniones IA dentro de cada contacto** (`src/components/meeting-recorder.tsx`): Dictado en vivo en español, casilla de autorización, resumen automático con `/api/ai/complete` (*Resumen, Puntos clave, Próximos pasos*) y guardado directo en las notas del contacto.
- **Asistente IA tipo burbuja mejorado**: Nueva acción `create_appointment` para **reservar reuniones directamente en el Calendario**, ruta `/networking` y aviso claro en pantalla cuando el navegador bloquea el micrófono en conexiones `http://`.
- **Composio Connect (MCP) y API v3**: Auto-detección de claves **`ck_...`** (validadas contra `https://connect.composio.dev/mcp` con `x-consumer-api-key`) y **`ak_...`** (API REST v3 con `x-api-key`), con redacción de claves y mejor contraste en avisos.

### Corregido
- **Sincronización en la nube con Supabase** (`/api/sync`, `drizzle/0003_sync_snapshot.sql`, `src/components/cloud-sync.tsx`): Escritorio y celular sincronizan automáticamente; respaldo optimizado (sin blobs pesados en `projects_v3`).
- **Ajustes móviles (`390×844`)**: Corregidos desbordes y solapamientos en *Contactos, Tareas, Notas, Contactos fríos, Propuestas, Calendario, Checklists* y contraste del embudo en *Analytics*.
- **Importador de respaldos**: Manejo seguro de `QuotaExceededError` en móviles.

---

## [2026-12-18] — v2.4.0

### Agregado
- **PWA para Android y Escritorio**: `manifest.webmanifest`, `sw.js`, `offline.html`, íconos `192/512/maskable`, botón **«Instalar aplicación»** y barra de navegación inferior móvil.
- **Bandeja unificada estilo Libredesk**: Estados, posponer, notas internas, prioridad, SLA, CSAT, macros `/` de 1 clic, Centro de Ayuda bilingüe ES/EN, Lead Routing real y auditoría en vivo.
- **Integración real con Lety.ai**: Endpoints `/api/lety/*`, `/api/webhooks/lety` y tarjeta de configuración en Integraciones.
- **Asistente IA con 16+ acciones**: Lectura del CRM, creación/actualización de registros y navegación rápida.

---

## [2026-07-20]

### Agregado
- **Módulo Acortador de URL** (`/url-shortener`): Crea enlaces cortos con tracking de clicks, etiquetas y botón copiar.
- **Módulo Enriquecimiento de datos** (`/enrichment`): 8 templates (Email Finder, Company Info, Social Profiles, Phone Verification, Tech Stack, Domain Analysis, Lead Scoring, Full Contact). Conecta con Composio/Snov.io/Apollo.
- **Módulo Constructor IA** (`/ai-builder`): Interfaz de lenguaje natural que auto-detecta módulo y ejecuta (tareas, notas, emails, pipeline, calendario, propuestas, automatizaciones). Historial de acciones.
- **Drag-and-drop sortable** (`src/components/sortable-list.tsx`): Componente reutilizable con @dnd-kit. Integrado en Tareas y Notas.
- **Módulo Focus** (`/focus`): Timer Pomodoro (15/25/45/60 min), progreso circular, tareas de enfoque, historial de sesiones.
- **Módulo Archivos & IA** (`/files`): Importar archivos, visualizar inline, preguntar a la IA sobre contenido.
- **Menú personalizable**: Agregar/quitar módulos del menú principal con persistencia.
- **Dark mode**: Override CSS global para compatibilidad completa en modo oscuro.
- **Workspace — Eliminación segura**: Modal que pide escribir nombre en MAYÚSCULAS para confirmar.
- **Workspace — Claves por espacio**: Bóveda de credenciales por workspace.
- **Workspace — Renombrar, copiar info, límite configurable (10 max)**.
- **Admin — Control de módulos por miembro**: Activar/desactivar funcionalidades por usuario.
- **ViewToggle**: Selector de vistas (Lista/Kanban/Calendario/Tablero) reutilizable.
- **Tareas**: 4 vistas + drag-and-drop en lista.
- **Notas**: 3 vistas + drag-and-drop en grid + enviar a recordatorio + etiquetas compartidas.
- **Contactos**: Detección de duplicados con fusión + transferencia a Prospección.
- **Checklists**: Bloqueo, paginación, categorías, etiquetas, proyectos, ↑↓ reordenar.
- **Calendario**: Sincronización via Composio (valida API key).
- **Radar**: Editable (email/phone/notas), exportar a pipeline, reabrir páginas.
- **ToDo**: Clonar, mover entre periodos, enviar a recordatorio.
- **Bóveda**: Generador de claves seguras (crypto) + modal cambiar clave.
- **Sistema de etiquetas compartido** (`src/lib/tags.ts`): Importable entre todos los módulos.
- **Email Tools mejorado** (`/email-finder`): 4 tabs — Finder (genera emails por nombre+dominio), Verificador (formato+dominio+typos), Escritor IA (genera borradores por tipo/tono: cold-outreach, follow-up, reunión, propuesta, agradecimiento), Limpiar lista (elimina duplicados, inválidos, temporales, marca personales).
- **Social Outreach** (`/social-outreach`): Gestión de outreach multicanal — LinkedIn, Twitter/X, Instagram, Facebook, TikTok. Agregar perfiles, enviar mensajes con templates personalizados, tracking de estado (draft/enviado/aceptado/respondido), exportar a CSV. Templates por plataforma (connection, message, InMail, DM, comment).
- **Lead Finder B2B** (`/lead-finder`): Localizador de leads estilo Snov.io — búsqueda por filtros + búsqueda IA en lenguaje natural. Leads verificados con score. Exportar CSV, enviar a Pipeline o Contactos.
- **Workspace aislados**: Cada workspace tiene sus propios datos (contactos, notas, tareas, etc.). Los datos globales (equipo, bóveda, etiquetas) siguen compartidos. Migración automática de datos viejos.

### Corregido
- **Buscador global mejorado** (Ctrl+K): 17 módulos buscables, 35 páginas, acciones rápidas, búsquedas recientes, workspace-aware, iconos.
- **Papelera** (`/trash`): Items eliminados se guardan 30 días con opción de restaurar. Auto-limpieza. Vaciar papelera con confirmación.
- **Meeting Reminders** (`/meeting-reminders`): Recordatorios automáticos multicanal (email/SMS/WhatsApp) para reuniones. IA genera mensajes + sugiere timing.
- **Módulo Suscripciones** (`/subscriptions`): Control de pagos recurrentes personales y profesionales. KPIs, alertas vencimiento, análisis de ahorro.
- **Cotizador IA** (`/ai-quoter`): Genera propuestas comerciales desde prompt. Secciones editables, copiar/exportar.
- **Banner de actualizaciones**: Popup con novedades de cada versión, dismiss persistente.
- **Protección de sesión**: Middleware redirige a preview si no hay cookie de auth. Rutas (app) protegidas.
- **Login con Google OAuth**: Botón "Continuar con Google" + configuración de social provider.
- **Recuperar contraseña**: Formulario + envío de email con enlace de reset via Resend.
- **hCaptcha en login**: Widget captcha, botón deshabilitado hasta resolver. Modo test sin API key.
- **Email provider (Resend)**: Envío real de emails transaccionales. Templates para reset y bienvenida.
- **Backup completo** (Ajustes → Cuenta): Exportar JSON + Importar/Restaurar desde archivo con recarga automática.
- **robots.txt + noindex**: Protección contra indexación en motores de búsqueda (robots.txt Disallow all, meta noindex, header X-Robots-Tag).
- **Auditoría de seguridad**: Verificado 0 API keys expuestas en el código. .env protegido por gitignore y nunca commiteado.
- **Página Sugerencias** (Ajustes): Formulario para enviar feedback/bugs/ideas a jkbotero78@gmail.com.
- **Documentación completa** (Ajustes): Guía paso a paso de cada módulo con "Cómo usar" + "Tips". Buscador integrado.
- **Toggle tema** en sidebar: Ícono sol/luna para cambiar claro/oscuro con un clic.
- Build Vercel: localStorage en render, NodeJS.Timeout, email/phone en radar, JSX workspaces, prefix duplicado app-nav.
- Bóveda: prompt() → modal propio.
- Calendario: botón sincronizar → modal con opciones y feedback.
