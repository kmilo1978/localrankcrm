# MADD — Multi-Agent Driven Development
## Metodología de desarrollo de software mediante agentes de IA
Versión 1.0 · 22 de diciembre de 2026

### Propósito
Crear un proceso repetible para transformar una idea en software, con separación de responsabilidades entre diseño, desarrollo y auditoría independiente. GitHub será la fuente de verdad del código y de la documentación. El propietario del producto (Juan Camilo Botero) aprueba el alcance, el diseño y las decisiones de avance.

## 1. Roles y responsabilidades

| Rol | Responsabilidad | Herramientas sugeridas |
|---|---|---|
| Propietario | Definir objetivos, revisar pantallas, priorizar cambios y aprobar entregas. | ChatGPT, GitHub |
| Arquitecto de producto | Organizar ideas, requisitos, módulos, MVP y generar los dos prompts iniciales. | ChatGPT u otro agente |
| Diseñador | Crear, iterar y entregar la interfaz aprobada. | Google Stitch |
| Desarrollador | Implementar frontend y después backend; realizar pruebas y corregir hallazgos. | Antigravity, Codex, T3 Code |
| Auditor externo | Evaluar diseño, código, funcionalidades y arquitectura sin ser el autor; emitir resultados verificables. | Sesión independiente; preferiblemente otro modelo de IA |

Los roles no exigen cinco herramientas diferentes. La independencia del auditor respecto a quien programa sí es obligatoria. El auditor no modifica directamente el código durante la revisión; propone cambios y verifica su implementación.

## 2. Flujo general

```mermaid
flowchart TD
    A[Conceptualización y alcance] --> B[DESIGN.md]
    A --> C[DEVELOPMENT.md]
    B --> D[Google Stitch: interfaz aprobada]
    D --> E[Exportación de diseño]
    C --> F[Programación frontend]
    E --> F
    F --> G[GitHub: código y documentos]
    G --> H[Auditoría externa]
    H --> I{¿Cumple criterio de salida?}
    I -- No --> J[Correcciones y sugerencias del propietario]
    J --> G
    I -- Sí --> K[Entrega final frontend y revisión del commit]
    K --> L[Diseño conjunto del backend]
    L --> M[Backend por módulos]
    M --> N[Pruebas y auditorías por módulo]
    N -- Hallazgos --> M
    N -- Aprobado --> O[Auditoría integral y despliegue]
```

## 3. Fase 1 — Conceptualización y preparación

**Responsable:** propietario + arquitecto de producto.

Antes de programar, definir:
- Problema, oportunidad, objetivos y público objetivo.
- Propuesta de valor y modelo de negocio.
- Funcionalidades principales, secundarias y excluidas del MVP.
- Módulos, pantallas, tipos de usuarios y permisos.
- Flujos de usuario y criterios de aceptación verificables.
- Tecnologías, repositorios reutilizables y licencias, integraciones y presupuesto.
- Dependencias, riesgos, restricciones y posibilidades de crecimiento.

**Entregables:**

| Documento | Contenido |
|---|---|
| PROJECT.md | Resumen, visión, requisitos, alcance, usuarios y criterios de aceptación. |
| DESIGN.md | Prompt maestro para generar la interfaz en Google Stitch. |
| DEVELOPMENT.md | Prompt maestro para implementar la aplicación. |
| ROADMAP.md | Fases, prioridades, hitos y dependencias. |

**Salida:** alcance y los dos prompts Markdown listos para utilizar. Ninguna programación empieza antes de definir estos elementos.

## 4. Fase 2 — Diseño en Google Stitch

**Responsable:** diseñador, con aprobación del propietario.

1. Introducir el contenido de DESIGN.md en Google Stitch.
2. Diseñar identidad visual, estructura, navegación, dashboard y pantallas de cada módulo.
3. Incluir escritorio y móvil, componentes reutilizables, formularios, tablas y estados vacíos, de error y carga.
4. Revisar, incorporar sugerencias y aprobar el diseño.
5. Exportar los recursos y el código disponibles; conservar capturas y especificaciones necesarias para reproducir el diseño.
6. Entregar al desarrollador el diseño exportado junto con PROJECT.md, DESIGN.md, DEVELOPMENT.md y ROADMAP.md.

**Salida:** interfaz aprobada y recursos accesibles. Los cambios relevantes de UX posteriores deben justificarse, registrarse y aprobarse.

## 5. Fase 3 — Implementación inicial del frontend

**Responsable:** desarrollador.

- Implementar la interfaz a partir del diseño aprobado, evitando improvisaciones.
- Construir navegación, formularios, filtros, búsquedas, tablas, dashboards, botones, modales y flujos completos.
- Implementar comportamiento simulado con datos de prueba, validaciones, estados y notificaciones.
- Usar componentes reutilizables y diseño responsive y accesible.
- Definir modelos y contratos preliminares para la futura API sin consolidar aún un backend complejo.
- Ejecutar las pruebas disponibles; documentar qué se simula y qué falta.
- Guardar en GitHub el código, documentación, instrucciones de ejecución y versión del diseño.

**Salida:** frontend navegable y reproducible, con un commit concreto disponible para el auditor.

## 6. Fase 4 — Auditoría externa iterativa

**Responsables:** auditor externo, desarrollador y propietario.

El auditor recibe el repositorio, commit exacto, diseño aprobado, criterios del proyecto e instrucciones de ejecución. Debe comparar la interfaz implementada con el diseño, inspeccionar el código y reproducir los flujos; no debe declarar aprobado nada que no haya podido verificar.

### Ciclo
1. Auditor revisa el commit y genera AUDIT_001.md (o siguiente número).
2. Clasifica hallazgos, aporta evidencia y propone cambios accionables.
3. Propietario revisa el informe, prioriza y añade sugerencias.
4. Desarrollador corrige y responde a cada hallazgo; ejecuta pruebas de regresión.
5. Desarrollador actualiza STATUS.md, CHANGELOG.md y GitHub con un nuevo commit.
6. Auditor revisa el nuevo commit, verifica correcciones y detecta regresiones.
7. Repetir hasta cumplir la puerta de aprobación.

### Auditorías esperadas
- Primera: detectar errores estructurales, funcionales y visuales.
- Segunda: verificar correcciones y encontrar nuevos problemas.
- Tercera: validación final de madurez del frontend; recomendada.
- Adicionales: obligatorias si no se cumple la salida o se incorporan cambios relevantes.

### Evaluación ponderada (propuesta)
Asignar una puntuación de 0 a 100 a cada categoría, sustentada en evidencia:

| Categoría | Peso |
|---|---:|
| Diseño y experiencia de usuario | 20% |
| Cumplimiento funcional del frontend | 20% |
| Calidad y organización del código | 15% |
| Arquitectura y escalabilidad | 15% |
| Rendimiento | 10% |
| Seguridad básica | 10% |
| Responsive y accesibilidad | 5% |
| Documentación y pruebas | 5% |
| Total | 100% |

Puntuación = suma de cada nota multiplicada por su peso. Lo no comprobado se registra explícitamente y no se considera aprobado. La nota indica el cumplimiento del alcance frontend, **no** el porcentaje de terminación de todo el software.

| Prioridad | Acción |
|---|---|
| P0 — Crítica | Corregir inmediatamente; bloquea avance. |
| P1 — Alta | Corregir antes de avanzar. |
| P2 — Media | Resolver o diferir con autorización y registro. |
| P3 — Baja | Mejora futura o refinamiento. |

### Formato mínimo de cada AUDIT_NNN.md
- Fecha, agente/modelo, repositorio, rama y SHA del commit auditado.
- Alcance, metodología, pruebas realizadas y limitaciones.
- Resumen ejecutivo y puntuación ponderada.
- Hallazgos con ID, prioridad, evidencia, ruta/archivo/pantalla, resultado esperado, cambio recomendado y prueba de aceptación.
- Estado de hallazgos anteriores: abierto, corregido, regresión, diferido aprobado.
- Plan de acción y dictamen: rechazado / revisión final / aprobado.

### Puerta de aprobación frontend
- Al menos dos auditorías externas; preferiblemente tres.
- Entre 90% y 94%: revisión final, no aprobación automática.
- 95% o más: elegible para aprobar, si todos los demás criterios se cumplen.
- Cero hallazgos P0/P1 pendientes; flujos críticos probados, presentación responsive y documentación actualizada.
- Propietario aprueba el avance y el auditor verifica la última versión de GitHub tras el cierre de correcciones.

El umbral es una regla operativa propuesta, no una garantía de ausencia de errores. Si el propietario solicita cambios importantes, actualizar alcance/diseño y reabrir el ciclo.

## 7. Fase 5 — Planificación del backend

**Responsables:** desarrollador y auditor externo, con aprobación del propietario.

Con el frontend aprobado, ambos acuerdan la arquitectura, limitaciones, dependencias y orden de desarrollo por módulos. Validar tecnologías y costos, reutilizar soluciones existentes (por ejemplo Supabase, n8n, Lety.ai, GoHighLevel o repositorios abiertos) solo cuando se ajusten al alcance y sus licencias, límites y seguridad.

| Documento | Contenido |
|---|---|
| BACKEND.md | Arquitectura, stack y decisiones técnicas. |
| DATABASE.md | Tablas, relaciones, migraciones y reglas de acceso. |
| API.md | Endpoints, contratos, errores y validaciones. |
| MODULES.md | Módulos, dependencias, alcance y orden de ejecución. |
| SECURITY.md | Autenticación, autorización, secretos, datos y controles. |
| INTEGRATIONS.md | Servicios externos, costos, límites y manejo de fallos. |
| TESTING.md | Estrategia de pruebas, criterios de aceptación y entornos. |

**Salida:** plan backend versionado y revisado. Los módulos no se implementan sin contratos y criterios de aceptación acordados.

## 8. Fase 6 — Backend por módulos

Para cada módulo:
1. Definir alcance, criterios de aceptación y contratos.
2. Implementar en una rama; sustituir simulaciones frontend por conexiones reales cuando proceda.
3. Ejecutar pruebas unitarias, de integración, permisos, casos de error y regresión según corresponda.
4. Subir cambios a GitHub y solicitar auditoría independiente.
5. Corregir, repetir pruebas y auditar si hay hallazgos.
6. Aprobar e integrar el módulo; actualizar documentación y estado.
7. Continuar con el siguiente módulo según sus dependencias.

No asumir que un módulo está terminado solo porque compila. El auditor verifica que funciona según el contrato y no rompe lo ya aprobado.

## 9. Fase 7 — Auditoría final y producción

- Validar el sistema completo, frontend y backend integrados, con datos de prueba representativos.
- Verificar roles, autorización, seguridad, rendimiento, flujos críticos y accesibilidad.
- Confirmar variables de entorno, migraciones, copias de seguridad, observabilidad y estrategia de reversión.
- Realizar pruebas de aceptación con el propietario en un entorno de pruebas.
- Resolver bloqueos y registrar deuda técnica aceptada.
- Auditar la versión final, etiquetar la entrega en GitHub y desplegar tras aprobación.
- Documentar operación, mantenimiento y seguimiento de incidentes.

## 10. Estructura estándar del repositorio

```text
nombre-proyecto/
├── README.md
├── AGENTS.md
├── CHANGELOG.md
├── docs/
│   ├── PROJECT.md
│   ├── DESIGN.md
│   ├── DEVELOPMENT.md
│   ├── ROADMAP.md
│   ├── STATUS.md
│   ├── DECISIONS.md
│   ├── audits/
│   │   ├── AUDIT_001.md
│   │   ├── AUDIT_002.md
│   │   └── AUDIT_003.md
│   └── backend/
│       ├── BACKEND.md
│       ├── DATABASE.md
│       ├── API.md
│       ├── MODULES.md
│       ├── SECURITY.md
│       ├── INTEGRATIONS.md
│       └── TESTING.md
├── design/
├── src/
├── tests/
└── assets/
```

La estructura de código se adapta al stack. AGENTS.md contiene reglas comunes; STATUS.md indica fase, último commit, estado, pendientes, auditorías y siguiente acción; DECISIONS.md registra qué se eligió, por qué y alternativas.

## 11. Plantillas de prompts maestros

### Prompt 01 — Diseño (DESIGN.md)
> Actúa como diseñador de producto UX/UI. A partir de PROJECT.md y ROADMAP.md, genera una especificación para Google Stitch. Incluye todas las pantallas del MVP, roles, navegación, diseño responsive, identidad visual, componentes reutilizables, flujos y estados de carga, error y vacío. Presenta la relación entre pantallas y los criterios de aceptación visuales. No añadas funcionalidades fuera del alcance sin marcarlas como propuestas. Solicita aprobación del propietario antes de cerrar y conserva los recursos exportados.

### Prompt 02 — Desarrollo (DEVELOPMENT.md)
> Actúa como desarrollador de software. Lee PROJECT.md, DESIGN.md, ROADMAP.md, AGENTS.md y los recursos de Stitch. Implementa primero el frontend de acuerdo con el diseño aprobado, con datos simulados y contratos preliminares. Documenta dependencias, instrucciones de ejecución, pruebas y limitaciones. Guarda todo en GitHub. No avances al backend sin aprobación del ciclo de auditorías. Ante un informe del auditor, responde a cada hallazgo con evidencia, cambios y pruebas; registra el nuevo commit y actualiza STATUS.md y CHANGELOG.md.

### Prompt 03 — Auditoría externa (AUDIT_NNN.md)
> Actúa como auditor independiente. Lee el alcance, diseño original y documentación, identifica el commit exacto, inspecciona el código y ejecuta los flujos y pruebas que sea posible verificar. Evalúa las ocho categorías ponderadas de MADD, registra limitaciones y clasifica hallazgos P0–P3 con evidencia, ubicación, recomendación y criterio de aceptación. Revisa hallazgos previos y regresiones. No modifiques directamente el código. Entrega un informe Markdown numerado y un dictamen de aprobación, revisión o rechazo según la puerta de control.

### Prompt 04 — Arquitectura backend (BACKEND.md)
> Actúa como arquitecto backend. Lee la versión del frontend aprobada y sus contratos preliminares, informes de auditoría, requisitos y decisiones. Define arquitectura, módulos, orden de implementación, datos, API, autenticación, permisos, integraciones, costos, pruebas y riesgos. Evalúa reutilización de servicios y repositorios según necesidades y licencias. Acuerda el plan con el auditor y el propietario antes de programar. Genera los documentos backend de MADD y criterios de aceptación por módulo.

## 12. Reglas permanentes y recuperación de contexto
- No iniciar proyectos sin conceptualización y prompts Markdown.
- No implementar interfaces sin diseño aprobado; registrar cambios de alcance.
- Versionar todo código y documentación; usar ramas y revisiones, no guardar secretos en GitHub.
- Mantener auditoría independiente y evidencias vinculadas a un commit.
- Verificar cada corrección y actualizar la documentación al cerrar sesiones.
- Completar las auditorías mínimas y la puerta de control antes del backend.
- Desarrollar backend por módulos; probar y auditar antes de integrar.
- No pasar a producción sin validación integral.
- Al iniciar cualquier sesión, leer AGENTS.md, PROJECT.md, STATUS.md, ROADMAP.md y el último informe de auditoría aplicable; comprobar git status, rama y commit. Al terminar, registrar cambios, pruebas, pendientes y próxima tarea.

## 13. Lista rápida de inicio
- [ ] Definir idea, alcance y MVP.
- [ ] Crear PROJECT.md, DESIGN.md, DEVELOPMENT.md y ROADMAP.md.
- [ ] Crear y aprobar interfaz en Google Stitch.
- [ ] Exportar diseño; implementar frontend.
- [ ] Subir código y documentación a GitHub.
- [ ] Auditar, corregir, subir y repetir al menos dos veces (idealmente tres).
- [ ] Validar 95% y cero P0/P1; verificar commit final.
- [ ] Acordar arquitectura backend.
- [ ] Implementar y auditar módulos.
- [ ] Completar auditoría integral y desplegar.

**Nota:** MADD, la ponderación y el umbral de 95% son convenciones propuestas para uniformar el proceso; pueden versionarse si se decide ajustarlas.
