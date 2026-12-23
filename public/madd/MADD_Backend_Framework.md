# MADD Backend — Multi-Agent Driven Development
## Metodología de arquitectura, desarrollo modular y auditoría del backend
Versión 1.0 · 22 de diciembre de 2026

Complemento del framework general MADD. Se activa cuando el frontend está aprobado, documentado y versionado en GitHub. Su objetivo es transformar la interfaz funcional simulada en un sistema integrado, seguro, mantenible y listo para operar.

## 1. Principios y responsables

- El backend se diseña antes de programarse y se implementa por módulos con dependencias explícitas.
- Cada módulo tiene criterios de aceptación, pruebas y auditoría independiente.
- GitHub es la fuente de verdad: código, migraciones, contratos, decisiones e informes se vinculan a commits concretos.
- No se duplican servicios existentes si una solución disponible satisface realmente la necesidad, con costos, licencia y límites aceptables.
- El propietario controla el alcance; el desarrollador implementa; el auditor verifica y no modifica directamente lo que audita.
- Los cambios de interfaz o de contratos aprobados requieren revisión y actualización del alcance.
- La aprobación se basa en evidencias, no en la impresión de que el sistema funciona.

| Rol | Responsabilidad |
|---|---|
| Propietario del producto (Juan Camilo Botero) | Definir prioridades, aprobar decisiones, costos, funcionalidades y despliegue. |
| Arquitecto backend | Diseñar arquitectura, datos, API, permisos, dependencias y plan modular. Puede ser un rol del agente desarrollador. |
| Desarrollador | Implementar infraestructura, módulos, integraciones, migraciones, pruebas y documentación; corregir hallazgos. |
| Auditor externo | Revisar diseño técnico, commits y ejecución con independencia; emitir dictámenes y verificar correcciones. |
| Agente de operaciones/QA (opcional) | Preparar entornos, automatización de pruebas, despliegue, observabilidad y recuperación, sin reemplazar al auditor. |

Herramientas sugeridas: ChatGPT para conceptualización, Antigravity/Codex/T3 Code para implementación, GitHub para código y revisión. Elegir un agente auditor en sesión independiente y, preferiblemente, un modelo diferente.

## 2. Flujo general

```mermaid
flowchart TD
    A[Frontend aprobado y commit identificado] --> B[Inventario y requisitos backend]
    B --> C[BACKEND.md: prompt de arquitectura]
    B --> D[BACKEND_DEVELOPMENT.md: prompt de implementación]
    C --> E[Diseño de datos, API, seguridad y módulos]
    D --> E
    E --> F[Auditoría de arquitectura]
    F --> G{¿Plan aprobado?}
    G -- No --> E
    G -- Sí --> H[Infraestructura y módulos base]
    H --> I[Implementar módulo según dependencias]
    I --> J[Pruebas y commit GitHub]
    J --> K[Auditoría independiente del módulo]
    K --> L{¿Módulo aprobado?}
    L -- No --> I
    L -- Sí --> M{¿Quedan módulos?}
    M -- Sí --> I
    M -- No --> N[Integración real frontend-backend]
    N --> O[Auditoría integral en staging]
    O --> P{¿Cumple puerta de producción?}
    P -- No --> Q[Correcciones y regresión]
    Q --> O
    P -- Sí --> R[Versión, despliegue y monitoreo]
```

## 3. Fase B1 — Recepción y diagnóstico del frontend

**Responsables:** arquitecto backend, desarrollador y propietario.

Entradas obligatorias:
- PROJECT.md, DESIGN.md, DEVELOPMENT.md, ROADMAP.md, AGENTS.md, STATUS.md y DECISIONS.md.
- Último informe aprobado del frontend; rama y SHA del commit validado.
- Pantallas y flujos aprobados, contratos preliminares, datos simulados y código exportado/desarrollado.
- Alcance comercial, actores, roles, planes de suscripción si aplican, integraciones y requisitos de privacidad.

Acciones:
1. Ejecutar el frontend de manera reproducible y revisar qué operaciones son mock, locales o ya reales.
2. Inventariar lecturas, escrituras, acciones, permisos, búsquedas, filtros, archivos, notificaciones, webhooks y procesos programados.
3. Mapear cada pantalla/flujo a un requisito, módulo, entidad y operación de backend.
4. Identificar dependencias externas, requisitos no funcionales (latencia, volumen, disponibilidad, recuperación) y casos límite.
5. Establecer el alcance de MVP, prioridades, datos sensibles y presupuestos. No inventar requisitos ausentes; registrarlos como decisiones pendientes.
6. Confirmar que el frontend aprobado sigue siendo la referencia y que los cambios necesarios de UX han sido autorizados.

Entregables: BACKEND_REQUIREMENTS.md (inventario y requisitos) y TRACEABILITY.md (matriz de correspondencia).

Formato de matriz:

| ID de flujo | Pantalla/acción | Módulo | Entidad/contrato | Rol autorizado | Criterio de aceptación | Estado |
|---|---|---|---|---|---|---|
| Ejemplo FL-01 | Crear contacto | Contactos | Contact / POST contacts | Rol autorizado del negocio | Persiste, devuelve registro, valida errores y aísla tenants si aplica | Pendiente |

**Puerta de salida:** ningún flujo crítico queda sin asignar a un requisito y un módulo.

## 4. Fase B2 — Arquitectura y planificación técnica

**Responsables:** arquitecto y desarrollador, con auditoría externa antes de comenzar la implementación.

Generar dos prompts iniciales en Markdown: BACKEND.md para arquitectura y BACKEND_DEVELOPMENT.md para programación. Ambos deben contener referencias al alcance y criterios de aceptación.

### Arquitectura
- Identificar componentes, límites de responsabilidad, flujos de datos y dependencias.
- El valor por defecto es una arquitectura modular simple; microservicios, colas, caché y servicios separados solo si requisitos y costos lo justifican.
- Comparar stack, hosting, licencias, mantenimiento, costos fijos/variables y opciones reutilizables; documentar elección y alternativa.
- Definir en qué capa viven las reglas de negocio y cómo se manejan transacciones, concurrencia y errores.

### Datos
- Diseñar modelo entidad-relación, tipos, claves, integridad, índices según consultas, retención y borrado.
- Planificar migraciones versionadas, datos semilla ficticios, backups y restauración; estrategia para cambios incompatibles.
- Si es SaaS multiempresa, definir identidad del tenant, pertenencia y aislamiento en servidor/base de datos; no confiar en filtros del frontend.
- Acordar tratamiento de datos personales y minimización; evaluar necesidades específicas de cumplimiento con asesoría pertinente.

### API, integraciones y automatizaciones
- Definir operaciones, entradas/salidas, esquemas, versiones, errores, paginación, filtros e identificadores.
- Documentar contratos en API.md y, cuando convenga, un esquema legible por herramientas (por ejemplo OpenAPI para REST).
- Acordar autenticación, autorización, validación y límites; pruebas de contrato con el frontend.
- Para webhooks, eventos o tareas: definir autenticidad, reintentos, duplicados, idempotencia, timeout, estados de ejecución y recuperación.
- Revisar límites, cuotas, sandbox, costos y disponibilidad de API antes de comprometer una integración.

### Seguridad y operación
- Definir autenticación, roles y permisos, segregación de clientes, manejo de secretos, sesiones, auditoría de acciones sensibles y límites de peticiones.
- Configurar entornos locales, pruebas/staging y producción separados, con variables propias y datos ficticios donde corresponda.
- Acordar cómo se medirá rendimiento, errores, consumo y disponibilidad; qué alertas necesita el negocio.
- Planificar pruebas y criterios de salida; validar integración continua y estrategia de despliegue/reversión.

### Reutilización de tu stack
Evaluar, según el proyecto, Supabase (datos y servicios de backend), n8n (orquestación), Lety.ai (agentes), GoHighLevel (CRM), Kapso (integraciones de mensajería) u otros proveedores y repositorios. Esto no significa incorporar todos: comparar contratos y capacidades disponibles, límites, costes, seguridad y dependencia del proveedor. No suponer que una capacidad está incluida en una licencia; verificar documentación y condiciones antes de usarla.

### Documentos obligatorios

| Archivo | Contenido |
|---|---|
| BACKEND.md | Prompt 01 y arquitectura aprobada, stack y diagrama. |
| BACKEND_DEVELOPMENT.md | Prompt 02: instrucciones y reglas de implementación. |
| BACKEND_REQUIREMENTS.md | Requisitos funcionales y no funcionales, inventario de mocks. |
| TRACEABILITY.md | Relación entre frontend, requisito, contrato, módulo y prueba. |
| DATABASE.md | ERD, datos, migraciones, índices, retención y backups. |
| API.md | Contratos, versiones, errores y ejemplos. |
| MODULES.md | Dependencias, orden, ficha y estado por módulo. |
| SECURITY.md | Identidades, permisos, amenazas y controles. |
| INTEGRATIONS.md | Proveedores, límites, credenciales por entorno y recuperación. |
| TESTING.md | Estrategia de pruebas, datos y criterios. |
| DEPLOYMENT.md | Entornos, CI/CD, observabilidad, recuperación y despliegue. |

**Auditoría previa:** el auditor revisa la arquitectura, contratos y dependencias, documenta hallazgos en BACKEND_ARCHITECTURE_AUDIT_001.md. El arquitecto corrige y repite hasta tener plan aprobado, sin bloqueos P0/P1. Esta revisión no sustituye las auditorías posteriores del código.

## 5. Fase B3 — Fundaciones e infraestructura

**Responsable:** desarrollador; revisión externa según ciclo modular.

1. Crear estructura del backend según el stack aprobado, dependencias reproducibles y README de ejecución.
2. Preparar entornos y configuración, .env.example sin secretos, permisos mínimos y almacenamiento seguro de credenciales.
3. Crear migraciones iniciales y datos semilla no sensibles; validar aplicar migraciones desde una base inicial.
4. Implementar autenticación, identidad, autorización y aislamiento de tenants cuando aplique; usar componentes probados antes de inventar mecanismos propios.
5. Definir convenciones de API, validaciones y errores; preparar logs estructurados y trazabilidad sin datos sensibles.
6. Establecer pruebas automatizadas y pipeline de integración continua (lint, tipos, build, pruebas y análisis de dependencias según stack).
7. Verificar ejecución local y staging, documentar costos y límites de infraestructura.

**Salida:** fundación reproducible, probada, versionada y aprobada. No conectar datos de producción para probar.

## 6. Fase B4 — Desarrollo por módulos

### Orden orientativo (ajustar a dependencias del proyecto)
1. Identidad, usuarios y roles.
2. Organizaciones/tenants y configuración, si aplica.
3. Entidades y lógica de negocio principal.
4. Módulos operativos: CRM, catálogo, reservas, etc., según el producto.
5. Integraciones, automatizaciones y webhooks.
6. Notificaciones, almacenamiento, reportes y procesos asíncronos.
7. Suscripciones/pagos, solo si pertenecen al alcance; respetar requisitos de proveedor y seguridad.
8. Administración, observabilidad y mantenimiento.

No todos los proyectos necesitan todos estos módulos. Priorizar los flujos del MVP y el grafo de dependencias.

### Ficha obligatoria de cada módulo
Archivo docs/backend/modules/MOD_NNN_nombre.md:
- Identificador, propósito, prioridad, alcance y exclusiones.
- Dependencias y responsable.
- Pantallas/acciones frontend y entidades afectadas.
- Contratos de API, permisos y reglas de negocio.
- Migraciones, eventos, integraciones y efectos secundarios.
- Criterios de aceptación (caso feliz, errores, permisos, límites y regresión).
- Pruebas, estado, commit auditado, hallazgos y decisión.

### Ciclo repetible por módulo
1. Definir ficha y criterios; verificar dependencias aprobadas.
2. Implementar en rama de trabajo; no introducir cambios fuera del alcance.
3. Aplicar migraciones y pruebas de forma controlada en desarrollo/staging.
4. Conectar el flujo frontend cuando corresponda; eliminar simulaciones de ese flujo.
5. Ejecutar pruebas unitarias, integración, contratos, permisos, casos negativos y regresión pertinentes.
6. Actualizar documentación, subir commit/PR a GitHub y pedir auditoría.
7. Auditor revisa evidencia, código y comportamiento: emite informe numerado.
8. Propietario prioriza y agrega sugerencias; desarrollador corrige y sube nuevo commit.
9. Auditor verifica correcciones y regresiones; repetir si quedan bloqueos.
10. Integrar solo tras aprobación y actualizar STATUS.md, MODULES.md y TRACEABILITY.md.

**Salida de módulo:** criterios de aceptación obligatorios cumplidos, pruebas pertinentes exitosas, cero P0/P1, evidencias y commit aprobados. Al menos una revisión externa por módulo y nueva verificación si hay correcciones. Módulos críticos requieren revisión reforzada; no sustituir la auditoría integral del backend.

## 7. Fase B5 — Integración real con el frontend

- Sustituir los mocks de cada flujo en alcance por operaciones reales del backend.
- Validar contratos de API y comportamiento cuando faltan datos, hay errores, sesiones expiran o la red falla.
- Probar persistencia real, lectura posterior, validación en servidor y control de acceso por recurso.
- Verificar roles y tenants de extremo a extremo; probar que usuarios no autorizados no pueden consultar/modificar recursos ajenos.
- Validar integraciones y automatizaciones en sandbox/staging, incluidas fallas del proveedor y efectos repetidos.
- Revisar consistencia de navegación, notificaciones, filtros, paginación, estados de carga y mensajes de error.
- Comprobar que los módulos juntos no rompan los flujos ya aprobados. Mantener mocks exclusivamente en pruebas o demostraciones explícitas.
- Actualizar TRACEABILITY.md: cada requisito del alcance debe apuntar a una prueba y evidencia real.

**Salida:** aplicación completa ejecutándose en staging con flujos críticos reales y sin dependencias pendientes del mock.

## 8. Fase B6 — Auditorías externas del backend integrado

Mantener la misma lógica MADD: auditor independiente → informe → revisión del propietario → correcciones del programador → nuevo commit → auditoría de verificación.

| Auditoría | Propósito |
|---|---|
| Integral 1 | Arquitectura implementada, lógica, datos, API, permisos, flujos, integraciones, resiliencia y código. |
| Integral 2 | Verificar todas las correcciones, detectar regresiones y repetir pruebas críticas. |
| Integral 3 (recomendada) | Validar madurez final, despliegue, rendimiento y seguridad operativa. |
| Adicionales | Obligatorias si no se cumple la puerta de producción o hay cambios materiales. |

Mínimo dos auditorías integrales independientes; tercera recomendada. La auditoría de diseño y las revisiones de módulos no cuentan como las auditorías integrales.

### Ponderación propuesta (100 puntos)

| Categoría | Peso |
|---|---:|
| Lógica de negocio y requisitos | 20% |
| Datos, integridad y migraciones | 15% |
| Seguridad, autorización y aislamiento | 20% |
| API, contratos e integraciones | 15% |
| Arquitectura y mantenibilidad | 10% |
| Rendimiento y resiliencia | 10% |
| Pruebas y regresión | 5% |
| Documentación y operación | 5% |
| Total | 100% |

Cada categoría recibe una nota de 0–100 con evidencia. Puntuación = suma de nota × peso. Los criterios no aplicables se justifican y se acuerda su redistribución antes de auditar; lo no verificado no se puntúa como aprobado. El porcentaje mide cumplimiento del alcance backend evaluado, no garantiza ausencia de defectos o vulnerabilidades.

### Prioridades
| Nivel | Acción |
|---|---|
| P0 crítica | Bloquea avance; atender inmediatamente. Ej.: pérdida de datos o acceso indebido grave. |
| P1 alta | Bloquea avance hasta verificar corrección. Ej.: flujo crítico roto, permisos incorrectos. |
| P2 media | Corregir o diferir con autorización y registro de riesgo. |
| P3 baja | Mejora futura o refinamiento. |

### Formato del informe
Archivo BACKEND_AUDIT_NNN.md (o auditoría de módulo con su ID):
- Fecha, auditor/modelo, tipo, rama, SHA de código y versión de migraciones, entorno y alcance.
- Métodos, pruebas ejecutadas, resultados y limitaciones.
- Puntuación y evidencia por categoría.
- Hallazgos: ID, prioridad, componente/archivo, reproducción, impacto, evidencia, recomendación y criterio de aceptación.
- Estado de hallazgos previos: abierto, corregido, regresión, diferido aprobado.
- Dictamen: rechazado / revisión final / aprobado; próximos pasos y bloqueos.

### Puerta de producción
- Dos auditorías integrales completadas como mínimo, idealmente tres.
- 95% o más en evaluación propuesta. 90–94%: revisión final, no aprobación.
- Cero hallazgos P0/P1 pendientes, sin omitir criterios críticos.
- Flujos obligatorios y casos de permisos aprobados; migraciones y restauración verificadas en entorno seguro.
- Integraciones reales o sus sandboxes probadas según alcance; costos y límites documentados.
- Pruebas de rendimiento según objetivos definidos, y operación/monitoreo comprobados.
- Propietario aprueba entrega; auditor confirma el SHA final, sin cambios sustanciales posteriores no revisados.
- Si hay funciones críticas sin verificar, no hay aprobación aunque la nota supere 95%.

## 9. Fase B7 — Despliegue, entrega y mantenimiento

1. Preparar staging y candidatos de release, variables de entorno, configuración y runbook.
2. Verificar pruebas y aprobación del commit final; etiquetar versión.
3. Planificar migraciones, respaldo y reversión. Confirmar responsable, ventana y autorización del propietario antes de modificar producción.
4. Desplegar mediante procedimiento aprobado, con controles de acceso y secretos fuera del repositorio.
5. Ejecutar smoke tests de flujos esenciales, comprobar estado, errores y alertas.
6. Monitorear impacto operativo, costos, latencia, errores y ejecución de procesos según objetivos.
7. Ante fallos graves, seguir el plan aprobado de mitigación/reversión, registrar incidente y reauditar.
8. Entregar instrucciones de operación, mantenimiento, soporte, actualización de dependencias y recuperación.

No aplicar cambios destructivos a datos reales sin autorización y plan de recuperación probado.

## 10. Estructura de GitHub

Usar el repositorio del proyecto existente; organizar el contenido según framework, monorepo o repos separados autorizados.

```text
nombre-proyecto/
├── README.md
├── AGENTS.md
├── CHANGELOG.md
├── .env.example
├── docs/
│   ├── PROJECT.md
│   ├── STATUS.md
│   ├── DECISIONS.md
│   ├── ROADMAP.md
│   ├── audits/
│   │   ├── BACKEND_ARCHITECTURE_AUDIT_001.md
│   │   ├── BACKEND_AUDIT_001.md
│   │   └── BACKEND_AUDIT_002.md
│   └── backend/
│       ├── BACKEND.md
│       ├── BACKEND_DEVELOPMENT.md
│       ├── BACKEND_REQUIREMENTS.md
│       ├── TRACEABILITY.md
│       ├── DATABASE.md
│       ├── API.md
│       ├── MODULES.md
│       ├── SECURITY.md
│       ├── INTEGRATIONS.md
│       ├── TESTING.md
│       ├── DEPLOYMENT.md
│       └── modules/
│           ├── MOD_001_nombre.md
│           └── MOD_002_nombre.md
├── src/
├── migrations/
├── tests/
└── configuración del pipeline CI/CD
```

Cada sesión inicia leyendo AGENTS.md, PROJECT.md, STATUS.md, MODULES.md, contratos relevantes y última auditoría; comprobar rama/commit y estado del repositorio. Al cerrar, registrar implementación, pruebas, pendientes, riesgos, próximo paso y SHA en STATUS.md; actualizar DECISIONS.md/CHANGELOG.md cuando corresponda. No incluir tokens ni contraseñas, datos reales sensibles ni archivos .env con secretos.

## 11. Cuatro prompts maestros reutilizables

### Prompt 01 — Arquitectura (BACKEND.md)
> Actúa como arquitecto backend del proyecto MADD. Lee el frontend aprobado, su SHA, PROJECT.md, DESIGN.md, STATUS.md, los informes de auditoría y contratos preliminares. Inventaría flujos y mocks, identifica requisitos y dependencias, diseña arquitectura simple, datos, API, autorización, seguridad, integraciones, entornos, pruebas y operación. Evalúa costos, reutilización y alternativas. Genera BACKEND.md y documentos de la fase B2, con decisiones, riesgos, bloques pendientes y orden de módulos. Solicita revisión del auditor independiente y aprobación del propietario antes de iniciar código backend.

### Prompt 02 — Desarrollo (BACKEND_DEVELOPMENT.md)
> Actúa como desarrollador backend MADD. Lee la arquitectura aprobada, contratos, criterios de aceptación, AGENTS.md y el estado actual de GitHub. Implementa primero fundamentos y luego exclusivamente el siguiente módulo con dependencias aprobadas. Usa rama y migraciones versionadas, validaciones del servidor, autorización, errores, pruebas y documentación; conecta el frontend sin alterar diseño ni contratos sin aprobación. Nunca guardes secretos ni uses datos reales para pruebas. Sube código y resultados, registra SHA, solicita auditoría, responde hallazgos con cambios y pruebas y espera su aprobación antes de integrar. Mantén STATUS.md y TRACEABILITY.md al día.

### Prompt 03 — Auditor externo (BACKEND_AUDIT_NNN.md)
> Actúa como auditor independiente MADD. Identifica tipo de revisión (arquitectura, módulo, integral), alcance, entorno y SHA. Revisa documentación, diseño técnico, código, cambios de esquema, contratos, lógica, permisos, aislamiento, integraciones, errores, pruebas y operación. Ejecuta verificaciones autorizadas en pruebas/staging, sin modificar datos reales ni exponer secretos. No atribuyas aprobación a lo no verificado. Usa ponderación MADD para la auditoría integral; clasifica hallazgos P0–P3 con evidencia reproducible y criterio de aceptación. Verifica correcciones previas y regresiones. No modifiques directamente el código. Entrega informe Markdown y dictamen; indica qué bloquea el avance.

### Prompt 04 — Integración y producción (DEPLOYMENT.md)
> Actúa como responsable de integración y entrega MADD. Lee el backend aprobado y la matriz de trazabilidad. Verifica que los flujos reales sustituyan mocks, que frontend y API respeten los contratos y que las pruebas integrales, permisos, migraciones, recuperación y límites operativos estén documentados. Prepara staging, plan de despliegue, rollback, observabilidad y smoke tests. No despliegues ni modifiques producción sin aprobación del propietario y auditoría final del SHA. Registra resultados, versión, mantenimiento y próximos pasos.

## 12. Checklist operativo

- [ ] Frontend aprobado y commit identificado.
- [ ] Inventario de flujos, mocks, requisitos y trazabilidad.
- [ ] Dos prompts Markdown iniciales generados.
- [ ] Arquitectura, datos, API, seguridad y módulos documentados.
- [ ] Arquitectura revisada por auditor y aprobada.
- [ ] Infraestructura, identidad, migraciones y pruebas base funcionando.
- [ ] Módulos implementados, probados, auditados e integrados.
- [ ] Frontend conectado a backend real en staging.
- [ ] Primera auditoría integral y correcciones registradas.
- [ ] Segunda auditoría integral y tercera si procede; 95% y cero P0/P1.
- [ ] Commit final aprobado; respaldo, recuperación y operación verificados.
- [ ] Despliegue autorizado, smoke tests y monitoreo activos.

**Nota de diseño:** los pesos, el umbral del 95%, el orden sugerido de módulos y la separación de auditoría de arquitectura, modular e integral son propuestas operativas para repetir la lógica del frontend sin confundir puntuación con garantía de seguridad. Adaptar requisitos concretos según alcance y riesgo.
