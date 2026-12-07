# BitaFly — Manual de Marca

> Guía oficial de identidad para cualquier pieza (publicidad, redes, video, presentaciones, web).
> Fuentes: valores reales del producto en `docs/bitafly-brand-visual-brief.md` y el código en producción.
> Última actualización: diciembre 2026.

---

## 1. Esencia de marca

**BitaFly** es un SaaS colombiano B2B que digitaliza la operación profesional de drones bajo la norma **RAC 100** de la Aerocivil (UAEAC): planeación, autorización de misiones, bitácora, mantenimiento de flota, expedientes de pilotos, seguridad operacional (SMS) y manuales — todo en una plataforma web + apps móviles (iOS/Android, incluido el controlador DJI RC Plus).

- **Categoría**: SaaS B2B de gestión operativa — vertical aviación no tripulada.
- **Personalidad**: seria pero no burocrática. Confiable, técnica, precisa; moderna y ágil, nunca "trámite de gobierno". Es la herramienta que reemplaza el Excel y el papel del operador profesional.
- **Diferenciador**: cumplimiento RAC 100 **nativo colombiano** (no genérico ni importado) + integración directa con el hardware que ya usa el piloto (controlador DJI, logs de vuelo).
- **Promesa en una frase**: *tu operación de drones, cumpliendo RAC 100, en un solo lugar.*

---

## 2. Logo y wordmark

- El wordmark **"BitaFly"** se escribe siempre en **Exo 2 italic** (en el código: variable `--font-brand`, clase `font-brand`). Es el único lugar donde se usa Exo 2.
- Escritura correcta: **BitaFly** — una sola palabra, "B" y "F" mayúsculas, el resto minúsculas. Nunca "Bitafly", "BITAFLY", "Bita Fly" ni "Bita-Fly" en el logotipo (en texto corrido es aceptable "Bitafly").
- **Color del wordmark**: slate/navy `#1A202C` sobre fondo claro, o blanco sobre fondo oscuro/naranja. El acento naranja puede aparecer en un detalle, no en toda la palabra.
- **Espacio de respeto**: dejar alrededor del wordmark un margen libre de al menos la altura de la "B" por cada lado. No pegar texto, bordes ni otros logos dentro de ese margen.
- **Tamaño mínimo legible**: no usar el wordmark por debajo de ~16 px de altura en digital; en impreso, que la "B" no baje de ~4 mm.

**No hacer con el logo:**
- No deformar, inclinar (más allá de su itálica propia), rotar ni aplicar sombras duras o 3D.
- No cambiar la tipografía del wordmark (siempre Exo 2 italic).
- No ponerlo sobre fondos de bajo contraste o imágenes cargadas sin una capa que garantice legibilidad.
- No recolorear la palabra completa con el naranja ni con colores fuera de la paleta.

---

## 3. Paleta de color (valores exactos de producción)

| Rol | Hex | Uso |
|---|---|---|
| **Primario / marca** | `#EC5B13` (naranja) | Logo, CTA principal, el acento de máximo impacto. **Un solo naranja dominante por composición.** |
| Hover del primario | `#EA580C` / `#C2410C` | Estados de interacción (no para composición estática). |
| **Secundario oscuro** | `#1A202C` (navy casi negro) | Fondos de contraste, superficies "premium", texto de alto contraste. |
| **Fondo neutro** | `#F8F6F6` / `#F7F8FA` | Fondo general — casi blanco, cálido, nunca blanco puro. |
| Superficie card | `#FFFFFF` | Tarjetas y paneles sobre el fondo neutro. |
| Texto secundario | `#64748B` / `#94A3B8` | Labels, metadatos, apoyo. |
| Éxito / positivo | `#10B981` / `#059669` | OK, aprobado, tendencias positivas. |
| Alerta / crítico | `#EF4444` (rojo) / `#F59E0B` (ámbar) | Vencimientos, advertencias — nunca decorativo. |

**Gradiente de marca** (solo detalles puntuales, no fondo masivo):
`linear-gradient(90deg, #EC5B13 0%, #F97316 40%, #EC5B13 60%, #C2410C 100%)`

**Regla de oro del color**: el naranja es el "hero" — va en el elemento que debe atraer la mirada primero (logo, CTA o un solo dato). El resto vive en navy `#1A202C` sobre fondo claro `#F8F6F6`, con blanco para superficies. No mezclar el naranja de marca con otros colores vibrantes/saturados: la paleta es intencionalmente acotada.

---

## 4. Tipografía

| Uso | Fuente | Notas |
|---|---|---|
| **Wordmark / marca** | **Exo 2 italic** | Solo el logotipo "BitaFly". |
| **Títulos de landing / marketing** | **Lexend** | Titulares de piezas de marketing y landing. No se usa en la app operativa. |
| **Cuerpo / UI general** | **Public Sans** (en la app, `font-sans`) | Texto de interfaz y cuerpo. Humanista, muy legible, carácter "digital moderno" sin ser fría. |
| **Iconografía** | **Material Symbols Outlined** | Estilo de línea (*outline*), nunca *filled*, nunca emoji ni íconos 3D. |

**Jerarquía para piezas externas**: la UI real usa pesos muy altos + mayúsculas + `tracking` ancho; eso funciona en un dashboard denso pero **se ve "gritado" en un anuncio**. Para publicidad: un solo elemento en peso muy alto (titular o dato hero) y el resto en peso regular/medio.

---

## 5. Lenguaje visual

- **Esquinas**: todo redondeado — radios de `12px` a `24px` (hasta `40px`/`2.5rem` en paneles hero). Nunca esquinas vivas.
- **Sombras**: sutiles (`shadow-sm`), profundidad discreta. Ni flat total ni neumorfismo pesado.
- **Superficie oscura como "hero"**: los paneles de mayor jerarquía usan fondo `#1A202C` sólido, texto blanco y un acento naranja. Este contraste oscuro-sobre-claro es el recurso visual más reconocible del producto.
- **Chips de estado**: pastilla redondeada con **punto de color** + texto (verde=OK, ámbar=por vencer, rojo=crítico/vencido). Útil si una pieza muestra la UI.
- **Contexto real**: la app se usa en computador de oficina y en la pantalla táctil de 7" del **controlador DJI RC Plus** en campo. Es válido mostrarla en ese contexto para comunicar "hecho para pilotos reales".

---

## 6. Dirección fotográfica

**Sí mostrar:**
- Drones **profesionales/comerciales** en operación real (DJI Matrice, Mavic, Air, Inspire).
- Pilotos con equipo de campo, controlador DJI RC Plus en mano, en contextos colombianos (paisaje andino, cultivos, obra civil, zonas urbanas, inspección de infraestructura).
- Interfaces del producto en dispositivos reales (laptop, RC Plus) integradas en la escena.
- Tonos cálidos/tierra o cielos despejados donde el naranja de marca pueda superponerse como acento.

**Evitar:**
- Drones de consumo/juguete o stock genérico "dron volando en playa al atardecer".
- Estética "startup genérica de Silicon Valley".
- Colores vibrantes fuera de la paleta (neón, pasteles, multicolor).
- Iconografía 3D, ilustraciones cartoon, emoji como gráficos.
- Cualquier imagen que sugiera uso recreativo/hobby — el producto es para **operación profesional regulada**.

---

## 7. Tono de voz

- **Tono**: directo, técnico-pero-claro, en español de Colombia. Confiado sin ser arrogante. Habla como un colega que se sabe el RAC 100 de memoria, no como un vendedor.
- **Evitar**: anglicismos innecesarios, superlativos vacíos ("la mejor del mundo"), jerga de startup ("revoluciona tu negocio").
- **Regla regulatoria crítica para no equivocarse**: el **permiso de operación lo da la Aerocivil (UAEAC)**, nunca "el RAC". El RAC 100 impone requisitos; la autoridad que autoriza es la Aerocivil. No prometer "aprobación garantizada" ni afirmar que BitaFly "autoriza" vuelos.

**Mensajes clave (sirven como titulares):**
- "Tu operación de drones, cumpliendo RAC 100 sin hojas de cálculo."
- "De la bitácora en papel al reporte que le sirve a la Aerocivil."
- "Todo lo que exige la UAEAC, en una sola plataforma."
- "Hecho para el piloto que vuela en campo, no solo para quien firma en la oficina."
- "Tu flota, tu tripulación, tu cumplimiento — en un solo lugar."

---

## 8. Checklist antes de aprobar un creativo

- [ ] El naranja `#EC5B13` aparece **una sola vez** como acento dominante (no disperso).
- [ ] El resto de la paleta es navy `#1A202C` + neutros; sin colores vibrantes ajenos.
- [ ] El wordmark está en Exo 2 italic, bien escrito ("BitaFly"), con espacio de respeto y contraste.
- [ ] El dron/equipo mostrado es de uso profesional, no de hobby.
- [ ] Texto simulado de UI con mayúsculas/peso alto **con moderación**.
- [ ] Contexto colombiano y de operación real, no oficina genérica.
- [ ] El mensaje es concreto (cumplimiento/control real), no "revolucionario" vacío.
- [ ] No se afirma que BitaFly autoriza vuelos ni que garantiza aprobación de la Aerocivil.
