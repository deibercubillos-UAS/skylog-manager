# 79 · Mejoras visuales del dashboard (seguimiento)

Registro del avance de la **pasada visual** de las secciones internas de la app (grupo `(v2)`).
Objetivo: identidad BitaFly consistente (naranja `#ec5b13`, navy `#1A202C`, ocean `#1d7fbf`;
`font-lexend` títulos, Public Sans cuerpo, Exo 2 italic solo en el wordmark), con principios
anti-IA y **sin inventar datos** (regla V1) ni tocar la lógica.

No confundir con el rediseño del **home público** (`/`): esa prueba vive en `/v3` y el usuario
decidió (6-dic-2026) **mantener el home como está**. Este documento es solo del **dashboard**.

## Estado por sección

| Sección | Ruta | Estado | Evidencia / notas |
|---|---|---|---|
| **Inicio (tablero por rol)** | `/inicio` | ✅ Hecho | dashboards por rol + loader de marca BitaFly (`1249c12b`, `236551be`) |
| **Operación — Bitácora** | `/operacion/bitacora` | ✅ Hecho | rediseño sobrio, filtros en pastilla, selectores, replay (`e5de666b`, `46881349`, `c83127e5`) |
| **Operación — Programación** | `/operacion/programacion` | ✅ Hecho | pulido sobrio, calendario móvil, botón flotante, selectores (`77bae4b2`, `85e006a5`, `550613aa`) |
| **Operación — Despacho** | `/operacion/despacho` | ✅ Hecho | pulido sobrio, tarjeta de riesgo GO/NO-GO (`c72c2af9`, `806da638`) |
| **Operación — Meteorología** | `/operacion/meteorologia` | ✅ Hecho | resalta datos fuera de umbral, selectores con ícono (`78623aec`) |
| **Operación — Tiempos de servicio** | `/operacion/duty` | ✅ Hecho | gráficas de horas §100.540, selectores con ícono (`7b4162bb`, `f32c5dd0`) |
| **SMS — Objetivos / Política / KPI-SPI / Tarjeta de riesgo** | `/sms/*` | ✅ Parcial | modal flotante del objetivo, política flotante, KPI vs SPI (`5f8bcfae`, `9c109684`, `8bcf5442`) |
| **SMS — resto** (matriz de peligros, riesgos, indicadores, mejora continua, reporte mensual, reportes y casos, asistente) | `/sms/*` | ✅ Hecho | ya eran card/grid (como Reportes): matriz-peligros peligros+controles en tarjetas, la matriz 5×5 de tolerabilidad se mantiene como grid con scroll (celdas 40px, leyenda con punto de color), indicadores ya usa puntos de color. Se añadió punto de color al chip de estado de los controles (matriz-peligros) y de los casos (reportes y casos, `CASE_STATUS_META`). mejora-continua/reporte-mensual/asistente son formularios/listas sin tablas (siguiente commit) |
| **Flota & Equipo — Aeronaves** | `/flota` | ✅ Hecho | tarjetas en móvil (sin scroll horizontal), chip de estado con punto de color, panel de edición reutilizable (`7975c48f`) |
| **Flota & Equipo — Equipo** | `/flota/equipo` | ✅ Hecho | tarjetas en móvil, chip «Sin existencias» (`1a35e2b3`) |
| **Flota & Equipo — Mantenimiento** | `/flota/mantenimiento` | ✅ Hecho | chips de estado con punto de color; tarjetas en móvil para «Vencimientos por aeronave» y «Eventos inesperados»; las tablas de log y de tareas del programa quedan con scroll propio (de escritorio) (`e4751c04`, siguiente) |
| **Flota & Equipo — Baterías** | `/flota/baterias` | ✅ Hecho | tarjetas en móvil para Baterías y Componentes, chips de estado con punto de color, panel de edición de componente reutilizable (siguiente commit) |
| **Flota & Equipo — Tripulación** | `/flota/tripulacion` | ✅ Hecho | tarjetas en móvil, chip de certificado médico con punto de color, panel de edición reutilizable (siguiente commit) |
| **Reportes** | `/reportes` | ✅ Hecho | ya era basado en tarjetas (sin tablas); pulido móvil: controles de generación a ancho completo y altura táctil (siguiente commit) |
| **Capacitación** | `/capacitacion` | ✅ Hecho | ya era card/grid; roster (matriz persona×3 pistas) ahora con tarjetas en móvil y punto de color en los chips de estado del roster y de cada evaluación |
| **Listas de chequeo** | `/listas-de-chequeo` | ✅ Hecho | ya 100% card/grid con tiles de color y acciones visibles; sin tablas ni estados → sin cambios |
| **Manuales** | `/manuales` | ✅ Hecho | ya card-based con estado por ícono+color (Leído/Pendiente) y dots de timeline → sin cambios |
| **Pólizas** | `/polizas` | ✅ Hecho | card-based; punto de color en el chip de vigencia (vigente/por vencer/vencida/…) |
| **Proveedores** | `/proveedores` | ✅ Hecho | card-based; punto de color en el chip activo/inactivo (el detalle de auditorías no tiene chips/tablas) |
| **AeroCivil** | `/aerocivil` | ✅ Hecho | card-based; punto de color en los chips del checklist del expediente, estado por zona y "Firmado" |
| **Cotizaciones** | `/cotizaciones` | ✅ Hecho | iframe full-screen a la herramienta autónoma (diseño aprobado con membrete BitaFly); nada que reestilizar en React |
| **Organización** | `/organizacion/*` | ✅ Hecho | registro de acciones e informe de importación → tarjetas en móvil (tabla solo en escritorio); punto de color en los chips de acción (creación/edición/eliminación) |
| **Perfil** | `/perfil` | ✅ Hecho | ya card-based; punto de color en el chip de 2FA «Activada» (los chips de rol se dejan como etiqueta de identidad) |
| **Suscripción** | `/suscripcion` | ✅ Hecho | historial de pagos → tarjetas en móvil (tabla solo en escritorio); la página ya era card-based |
| **Admin** | `/admin/*` | ✅ Hecho | plataforma (estado de suscripción, «sin cuenta», release «vigente») y socios (estado del socio) con punto de color; comisiones ya era card con acciones visibles |

## Orden propuesto
1. Flota & Equipo (flota, equipo, mantenimiento, baterías, tripulación) ← **✅ completo**
2. Reportes ← **✅ completo**
3. SMS (resto) ← **✅ completo**
4. Documentación (capacitación, listas, manuales, pólizas, proveedores, aerocivil, cotizaciones) ← **✅ completo**
5. Organización / Perfil / Suscripción / Admin ← **✅ completo**

**Pasada visual del dashboard COMPLETA** (todos los grupos ✅). Patrón aplicado: identidad BitaFly, tarjetas en móvil donde había tablas, chips de estado con punto de color, acciones a la vista; sin inventar datos (V1) ni tocar la lógica.

## Mejoras funcionales recientes (no visuales, para referencia)
- `/plataforma` (superadmin): al expandir una organización se listan sus cuentas inscritas
  (nombre · correo · rol · «sin cuenta»). Solo lectura (`b900c29c`).

> Marcar cada sección con ✅ al terminar su pasada y anotar el commit.
