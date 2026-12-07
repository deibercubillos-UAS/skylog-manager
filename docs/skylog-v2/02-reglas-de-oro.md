# BitaFly — Reglas de oro

Las reglas que **nunca** se rompen en esta aplicación, en una sola página. Resumen vivo de lo que ya rige el proyecto
([`01-reglas.md`](01-reglas.md), `CLAUDE.md`, la bitácora de decisiones) y de lo aprendido construyéndola. Si una regla de aquí
choca con una del detalle, **manda la del detalle** ([`01-reglas.md`](01-reglas.md) o la decisión citada).

[← Índice maestro](00-INDICE.md)

> **Cómo usarlas:** antes de cambiar algo, revisa la sección que toca. Si crees que una regla debe romperse, no se rompe en
> silencio: se le dice al dueño, se decide y se anota en [`51-bitacora.md`](51-bitacora.md) con fecha y motivo.

---

## 1 · La verdad primero

1. **Nunca se fabrican datos operacionales.** Horas, vuelos, eventos, fechas de vencimiento: o vienen de una fuente real o no existen. Plantillas y definiciones sí; datos, jamás (V1).
2. **Si un dato no existe, la pantalla lo dice.** No rellena, no estima en silencio, no inventa un valor «razonable» (V3).
3. **Nada de columnas derivadas.** Totales, tasas, zonas de riesgo, porcentajes de cumplimiento se calculan al leer, no se guardan (V4).
4. **Lo que no se pudo probar se dice.** «Compila» no es «funciona». Todo cambio se entrega con lo que se verificó y lo que no (V5, Q4).
5. **No se inventan direcciones, campos ni respuestas de servicios de terceros.** Si no hay documentación o una prueba real, se escribe «no comprobado» (caso DJI, decisiones 224–225).

## 2 · Producción es sagrada

6. **`main` es producción** (bitafly.com, clientes reales, pagos reales). Se trabaja directo en `main` y todo cambio se publica, pero **solo después de** `npm run lint`, `npm run build` y `npm run test:domain` en verde.
7. **Una migración de base de datos la aplica el dueño**, pegada en el SQL Editor de producción, y vive siempre en `supabase/migrations/`. Nunca esquema creado a mano en la consola (E6).
8. **El código tolera que una migración nueva aún no esté aplicada**: responde «falta aplicar la migración» o no muestra el dato; la lista principal nunca lee columnas nuevas.
9. **Nada destructivo sin confirmar.** Borrar, sobrescribir, cobrar, enviar correos o publicar hacia afuera se pregunta antes, salvo autorización clara del dueño.
10. **CI en verde.** Una falla pasajera (p. ej. descarga de fuentes de Google) se re-ejecuta; una falla real se arregla, no se ignora.

## 3 · Seguridad

11. **Cada API verifica sesión y rol en el servidor**, no solo en la pantalla. Sin sesión → 401; sin permiso → 403. Un botón oculto no es un permiso.
12. **Campos explícitos** al insertar o actualizar; nunca `insert({ ...body })`.
13. **Un error de base de datos jamás llega al usuario tal cual.** Se usa `dbError(error, 'ruta')`: el detalle va al registro del servidor y la persona recibe un mensaje claro (decisión 223).
14. **Todo endpoint público lleva límite de peticiones** (`checkRateLimit`). Todo texto de usuario en un correo pasa por `escHtml()`.
15. **Los archivos privados se descargan por el servidor**, con verificación de organización; nunca URLs directas.
16. **Los secretos no se pegan en el chat ni se comitean.** Llaves y contraseñas van por el canal seguro; en informes se escribe `[REDACTADO]`.
17. **No se pide la contraseña de otro servicio** (p. ej. la cuenta DJI de un piloto) sin una vía oficial, una revisión jurídica y un aviso claro de riesgos al usuario (`46-sincronizacion-nube-dji.md`).
18. **La información propia y de los clientes es privada.** Correos, nombres y datos de vuelo no se mandan a servicios externos sin permiso explícito.

## 4 · Datos y tiempo

19. **Un dato vive en un solo lugar** (E1). Una acción se pide una sola vez (E2).
20. **Toda tabla nace con RLS, `organization_id` y su política**, en la misma migración (E4).
21. **La base corta en silencio a 1.000 filas.** Reportes y sumas leen todas las páginas (`fetchAllPages`); las listas de pantalla paginan.
22. **La hora sin zona es hora de Colombia (UTC−5).** Se convierte con `asBogotaInstant` antes de guardar; si no, queda 5 horas corrida.
23. **Las multi-organización no se mezclan.** Cada consulta se acota por la organización activa; una persona puede estar en varias.

## 4b · Los eventos no se borran

24. **Un vuelo, un despacho o un reporte es un evento: se corrige o se anula, no se borra.** Siempre con motivo obligatorio, autor y fecha, y con el antes y el después en el registro de acciones (decisión 221).
25. **La constancia no se reescribe.** El despacho (verificaciones y riesgos) es inmutable; el piloto de un vuelo despachado no se cambia.
26. **Un caso sin salida no existe.** Si algo puede quedar abierto para siempre (un despacho huérfano), debe haber una forma de cerrarlo por quien corresponde (decisión 226).

## 5 · Normativa y clientes

27. **Hacia afuera, formato fijo; hacia adentro, del cliente** (C2 y C3). Lo que se radica ante la Aerocivil conserva su formato exacto; los procedimientos, listas y currículos son de cada organización.
28. **La norma se precarga, no se impone** (C1). Todo catálogo oficial entra como plantilla editable y admite entradas propias del cliente (C5).
29. **El sistema propone, una persona confirma** (S3). Ningún evento se vuelve reporte solo; ningún vuelo importado entra a la bitácora sin revisión.
30. **Evidencia, no declaración** (S1). El sistema demuestra el cumplimiento, no se lo pide al cliente.
31. **Los datos de seguridad operacional están protegidos por norma** (S4): acceso restringido, custodio identificado, nada bajo custodia legal se modifica.

## 6 · Verificación

32. **La lógica de negocio vive en una capa pura con pruebas** (`packages/domain`). Los límites numéricos de la norma no se verifican de memoria (Q2).
33. **`lint` + `build` limpios no bastan** para lógica regulatoria (Q3). Se prueban los casos borde y, si se puede, la pantalla real.
34. **La prueba declara su límite:** con datos sintéticos, sin la base real, sin un log real, en un solo dispositivo. Se escribe.
35. **Una función sin uso real no carga esquema** (E5). Se construye lo que un usuario real necesita, no lo que «podría servir».

## 7 · Cómo trabajamos

36. **Todo en español claro**, sin jerga innecesaria. Primero qué cambió y qué debe hacer el dueño; el detalle técnico después.
37. **Una decisión se registra con fecha y motivo**, en `51-bitacora.md` (D6). Un documento nuevo se anota en el índice; ningún `.md` pasa de 500 líneas (D1).
38. **Lo que el dueño ya decidió no se reabre.** Si Sentry no, no se vuelve a proponer; si «solo `main`», no se vuelve a la rama vieja.
39. **Se entrega terminado y publicado**, o se dice con claridad qué falta. Nada queda «hecho» solo en una sesión.
40. **Lo pendiente del dueño se nombra:** migraciones por aplicar, claves por configurar, pruebas en dispositivo. No se da por resuelto lo que depende de él.

---

## Las cinco que más se olvidan

| Regla | Por qué importa |
|---|---|
| **22** — hora de Colombia | Un vuelo 5 h corrido cambia el día, el reporte mensual y los límites de horas |
| **21** — el tope de 1.000 filas | Un reporte incompleto sale sin avisar |
| **13** — nunca el error técnico | Filtra tablas, columnas y políticas |
| **24** — los eventos no se borran | Es la evidencia ante una auditoría |
| **34** — declarar lo no probado | La confianza del cliente se construye con lo que sí se dijo que no se sabía |

---

*Creado 2026-12-07 a pedido del dueño. Resume y no reemplaza [`01-reglas.md`](01-reglas.md); modificar con acuerdo explícito del dueño.*
