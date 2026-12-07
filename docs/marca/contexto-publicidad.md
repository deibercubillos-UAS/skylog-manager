# BitaFly — Contexto completo para IA de publicidad (pegar en el chat)

> Documento único y autosuficiente para darle contexto a una IA (Gemini, etc.) y desarrollar publicidad coherente: qué es, cómo funciona, qué ofrece, ventajas, planes y marca.
> Para más profundidad: `docs/marca/manual-de-marca.md` (marca), `docs/bitafly-product-brief.md` (producto, 556 líneas), `docs/bitafly-brand-visual-brief.md` (prompts de imagen con hex).
> Última actualización: diciembre 2026.

---

## 1. Qué es BitaFly

Plataforma SaaS colombiana B2B que digitaliza la operación **profesional** de drones (UAS) bajo la norma **RAC 100** de la Aerocivil (UAEAC). Centraliza todo el ciclo de vida de un vuelo —planear, autorizar, despachar, registrar, reportar y auditar— en una sola plataforma web + apps móviles (iOS y Android, incluido el controlador **DJI RC Plus** en campo). Reemplaza el Excel, el papel y las carpetas físicas dispersas de un operador de drones.

**Problema que resuelve:** los operadores en Colombia deben cumplir un marco regulatorio exigente (bitácoras, órdenes de trabajo, reportes SMS, evaluaciones SORA, checklists de prevuelo, expedientes de pilotos con documentos vigentes, manuales con acuse de lectura, seguros RCE, reportes de ocurrencias VOR/MOR). Antes de BitaFly todo eso se llevaba en hojas de cálculo y procesos manuales. BitaFly lo unifica.

**Para quién:** empresas operadoras (topografía, agricultura de precisión, inspección de infraestructura, filmación, seguridad, delivery), escuelas de formación UAS certificadas, y pilotos independientes.

## 2. Cómo se accede

- **Web:** https://bitafly.com (dashboard autenticado).
- **Apps móviles:** iOS y Android (nativas con Capacitor) que cargan la misma plataforma, optimizada para la pantalla táctil de 7" del **controlador DJI RC Plus** que usan los pilotos en campo.

## 3. Qué ofrece — planes

Suscripción mensual o anual (pasarela de pago colombiana). Cuatro planes:

| Plan | Perfil | Drones | Pilotos operativos | Baterías |
|---|---|---|---|---|
| **Piloto** | Piloto autónomo / unipersonal | ilimitados | 1 | ilimitadas |
| **Escuadrilla** | Empresa pequeña | 3 | 5 | ilimitadas |
| **Flota** | Empresa mediana | 10 | 10 | ilimitadas |
| **Enterprise** | Empresa grande / escuela UAS | ilimitados | ilimitados | ilimitadas |

- El **Gerente General** y el **Gerente SMS** no cuentan contra el límite de pilotos (son roles administrativos).
- **Prueba gratis:** plan Piloto con 15 días (mensual) / 30 días (anual), sin tarjeta.
- **Add-ons:** piloto adicional y dron adicional para ampliar cupos.
- **Fase 0 de certificación:** empresas en proceso de certificación como Explotador UAS pueden usar gratis el plan Escuadrilla hasta 6 meses.
- **Período de gracia:** escuelas socias y asesores pueden regalar períodos de prueba (por defecto 90 días) a pilotos nuevos.

## 4. Roles de usuario

| Rol | Nombre visible | Quién es |
|---|---|---|
| Gerente General (GG) | admin | Dueño / representante legal. Acceso total. |
| Jefe de Pilotos (JP) | jefe_pilotos | Responsable operativo: flota, misiones, tripulación. |
| Gerente SMS (GSMS) | gerente_sms | Responsable del Sistema de Gestión de Seguridad. |
| Piloto / Tripulante | piloto | Opera drones, despacha sus vuelos, gestiona su expediente. |
| Piloto Independiente | (admin de su org unipersonal) | Es su propio GG; crea planeaciones libres; sin el grupo "Documentación". |

## 5. Módulos y funcionalidades (qué hace, en detalle)

**Flota.** Inventario de aeronaves (serie, modelo, horas de vuelo acumuladas de logs DJI), **mantenimiento mayor** (con técnico) y **mantenimiento menor** (del piloto), ambos configurables por horas/días y que **bloquean el despacho** del dron al vencer; baterías con conteo de ciclos; tech/payloads (cámaras, sensores, gimbales).

**Tripulación.** Expediente digital por piloto (cédula, diploma UAS, examen teórico, certificado médico con vencimiento, CIPU, contacto de emergencia); invitación de tripulantes por correo; onboarding masivo vía Excel.

**Planeación de vuelo.** Mapa para dibujar la zona de operación, altitud, tipo de operación RAC 100, municipio; descarga **KMZ** y **PDF** del plan; widget de clima integrado. (Exclusivo del Piloto Independiente crear planeaciones libres.)

**Programación de misiones (órdenes de vuelo).** El GG/JP crea la orden (PIC, dron, tipo RAC 100, fecha, zona), con el formato **Apéndice 13** oficial de la Aerocivil; notifica al piloto asignado; descargable como KMZ/PDF; exige una evaluación **SORA** completa antes de autorizar.

**Bitácora de vuelo (logbook).** Despacho manual o flujo simplificado del Piloto Independiente; **importación automática de logs DJI** (conectar el RC Plus → BitaFly procesa cada vuelo con fecha, duración, GPS y alertas) con **auto-sincronización** que vigila la carpeta cada 20 s; wizard de despacho con pasos de seguridad configurables (salud del piloto, inventario, **evaluación de riesgos** contra la matriz del GSMS, prevuelo por modelo, briefing) y **bloqueo por capacitación** si el examen interno no está aprobado.

**Replay de vuelo GPS.** Reproducción animada de la trayectoria del dron con las condiciones meteorológicas históricas exactas del momento. Retención por plan:

| Plan | Retención | Máx. vuelos con replay |
|---|---|---|
| Piloto | 30 días | 10 |
| Escuadrilla | 90 días | 50 |
| Flota | 180 días | 200 |
| Enterprise | Permanente | Ilimitados |

**Clima UAV.** Score de aptitud de vuelo **0–100** (viento, ráfagas, visibilidad, precipitación, lluvia, índice Kp geomagnético NOAA); ≥70 = APTO. Fuentes: Open-Meteo y NOAA Space Weather. Aparece al programar, al despachar y en el replay.

**Seguridad SMS y cumplimiento.** Hub alineado con las circulares de Aerocivil: **SORA** (GRC/ARC/SAIL), **matriz de riesgos 5×5** editable (semilla OACI Doc 9859), registro de **peligros**, **indicadores SPI/KPI** con línea base y planes de acción, **autoevaluación GAP** (100 preguntas del Apéndice 1), **acciones correctivas** consolidadas, **barreras de seguridad**, seguimiento de casos y **reportes VOR/MOR** (formularios públicos `/vor/{org}` y `/mor/{org}`, con QR para el hangar), plazos IRIS (5 días hábiles MOR, Directiva 02-24), **protocolos** (checklists), **auditoría** append-only, y **+20 reportes descargables** con logo/fecha/firma, incluido el **Reporte Operacional Mensual UAS** exigido por Aerocivil.

**Capacitación.** Programas de Operaciones y Mantenimiento con cronograma recurrente y **examen interno calificado** (el de Operaciones bloquea el despacho si no se aprueba); más Capacitación SMS para todo el personal.

**Proveedores.** Listado con **checklist de auditoría** personalizable y % de cumplimiento, con reportes por proveedor o consolidados.

**Manuales de la empresa.** Repositorio con control de versiones, **acuse de lectura** por miembro, seguimiento de quién leyó, y **acta de lectura en PDF** válida como evidencia RAC 100/SMS.

**Notificaciones in-app en tiempo real** (manuales, misiones, alertas de dron, umbrales de mantenimiento, expedientes) y **anuncios** a toda la organización o por rol.

**Pólizas RCE y contactos de emergencia; inventario de operación; cotizaciones.**

## 6. Ventajas / diferenciadores (ángulos de venta)

1. **Cumplimiento RAC 100 nativo colombiano** — construido para la norma de la Aerocivil, no genérico ni importado de otro país.
2. **Hecho para el piloto en campo** — corre en el controlador DJI RC Plus, no solo en la oficina.
3. **Reemplaza Excel/papel** con evidencia lista para auditoría de la Aerocivil (formatos oficiales: Apéndice 13, Reporte Operacional Mensual UAS, actas de lectura).
4. **Integración directa con el hardware** — importa los logs DJI y calcula horas de vuelo y ciclos de batería automáticamente.
5. **Replay GPS** de cada vuelo con el clima histórico exacto.
6. **SMS aeronáutico completo** (SORA, matriz de riesgo, SPI/KPI, GAP, VOR/MOR, acciones correctivas).
7. **Seguridad operativa activa**: bloquea el despacho de drones en mantenimiento o de pilotos sin capacitación/examen vigente.
8. **Decisión de vuelo informada** con el score meteorológico APTO/NO APTO.
9. **Multi-rol y multi-organización** con matriz de permisos por rol.
10. **Onboarding exprés** por Excel para digitalizar una operación completa de una vez.

## 7. Público por segmento

| Segmento | Dolor | Ángulo de mensaje |
|---|---|---|
| Empresa operadora | gestión dispersa, riesgo de auditoría | control centralizado, evidencia lista |
| Escuela de formación UAS | seguir a decenas de estudiantes/pilotos | panel de socio, regalar pruebas, comisiones |
| Piloto independiente | sin sistema formal, verse profesional | plan económico, bitácora pro desde el RC Plus |

## 8. Identidad de marca (resumen)

- **Wordmark:** "BitaFly" siempre en **Exo 2 italic**. Escritura correcta: BitaFly (una palabra, B y F mayúsculas).
- **Color:** naranja de marca `#EC5B13` como **único acento "hero"** por composición; resto en navy `#1A202C` sobre fondo claro `#F8F6F6`, blanco para superficies. Semánticos: verde `#10B981` (OK), ámbar `#F59E0B` / rojo `#EF4444` (alerta). Sin colores vibrantes fuera de la paleta.
- **Tipografía:** Lexend (titulares de marketing), Public Sans (cuerpo/UI), Material Symbols Outlined (íconos de línea, nunca filled ni emoji).
- **Visual:** esquinas redondeadas, sombras sutiles, paneles "hero" navy con acento naranja; chips de estado con punto de color.
- **Foto:** drones profesionales (DJI Matrice/Mavic/Air/Inspire) en contexto colombiano real (andino, cultivos, obra, infraestructura); evitar drones de hobby, stock genérico, estética startup y colores fuera de paleta.
- **Tono:** directo, técnico-claro, español de Colombia; confiado sin arrogancia; sin anglicismos ni superlativos vacíos.

## 9. Titulares que funcionan

- "Tu operación de drones, cumpliendo RAC 100 sin hojas de cálculo."
- "De la bitácora en papel al reporte que le sirve a la Aerocivil."
- "Todo lo que exige la UAEAC, en una sola plataforma."
- "Hecho para el piloto que vuela en campo, no solo para quien firma en la oficina."
- "Tu flota, tu tripulación, tu cumplimiento — en un solo lugar."

## 10. Reglas duras (no romper en ningún anuncio)

- **La Aerocivil (UAEAC) es quien autoriza** la operación. El RAC 100 impone requisitos; BitaFly **no** autoriza vuelos ni garantiza aprobación. No prometer "aprobación garantizada".
- Un solo naranja dominante por pieza; nunca recolorear el wordmark completo con el naranja.
- No mostrar la marca sobre fondos de bajo contraste ni deformar el wordmark.
- No inventar cifras, clientes ni testimonios que no existan.
