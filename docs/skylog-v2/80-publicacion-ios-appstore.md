# 80 · Publicación en App Store (iOS)

App Capacitor que carga `bitafly.com` por URL remota (misma base que Android). Team ID **7QG49WQ8UP**, App ID App Store Connect **6840444980**, bundle `com.bitafly.app`.
Este documento consolida los dos **bloqueantes de revisión de Apple** y la información de App Store Connect.
No confundir con [`77-publicacion-google-play.md`](77-publicacion-google-play.md) (Google Play).

> **La app iOS ya fue APROBADA (verificado 6-dic-2026): "1.0 Ready for Distribution".** Los dos bloqueantes abajo ya están resueltos; este doc queda como referencia para futuras actualizaciones y reenvíos.

## Estado de los bloqueantes

| Bloqueante | Estado | Nota |
|---|---|---|
| **Borrado de cuenta en la app** (Apple 5.1.1(v)) | ✅ Resuelto | Borrado in-app en **Perfil → Privacidad y datos → Eliminar mi cuenta** (`_PrivacySection.js` → `GET/DELETE /api/perfil/cuenta`): muestra el impacto, exige confirmar el correo, cierra sesión y anonimiza lo que tiene retención obligatoria. URL pública: **https://bitafly.com/eliminar-cuenta** |
| **Cuenta demo para el revisor** | ✅ Resuelto | Org `BitaFly QA - Organización de Prueba` con datos reales (8 miembros, 18 vuelos, 14 misiones, 2 aeronaves). Cuenta Gerente General **`qa.gerente@bitafly-test.local`**, confirmada y **sin 2FA**. La contraseña ya está en App Store Connect → App Review Information (no se guarda en el repositorio) |

> Los datos demo de esa org están protegidos por el trigger de retención (no se borran desde la app), así que el entorno del revisor es estable (ver memoria `qa-datos-demo-sembrados`).

## App Review Information (pegar en App Store Connect)

- **Sign-in required**: Sí.
- **User name**: `qa.gerente@bitafly-test.local`
- **Password**: _(la fija/entrega el equipo; no se guarda en el repositorio)_
- **Notes** (sugerido):
  > BitaFly is a drone-operations SaaS for Colombian operators (RAC 100 / RAC 219 SMS). The app is a remote-URL wrapper of bitafly.com. Sign in with the demo account above (General Manager role) to see the full dashboard: flights, missions, dispatch, fleet, SMS, documentation and subscription. Account deletion is available in-app under **Perfil → Privacidad y datos → Eliminar mi cuenta**, and also documented at https://bitafly.com/eliminar-cuenta . The demo account's organization keeps regulatory records under legal retention, so its seeded data stays stable for review.

## URLs para la ficha / App Privacy

- **Support URL**: https://bitafly.com (contacto: `soporte@bitafly.com`)
- **Privacy Policy URL**: https://bitafly.com/politica-privacidad
- **Account deletion URL**: https://bitafly.com/eliminar-cuenta

## Para futuras actualizaciones / reenvíos (dependen del equipo)

La v1.0 ya está aprobada. Para una versión nueva, los pasos que ejecuta el equipo (fuera del repositorio) son:

1. En **App Store Connect**: cargar el build nuevo (Xcode → Archive → Distribute), mantener/actualizar la información de App Review de arriba (la cuenta demo sigue sirviendo) y reenviar.
2. Si se cambia la contraseña de la cuenta demo, actualizarla también en App Review Information. No comitearla.
3. Verificar que el build apunte a producción (`bitafly.com`) y que el borrado de cuenta se vea en el recorrido del revisor.

## Referencias

- Estado general de publicación iOS y fases previas: memoria `v2-publicacion-ios-appstore`.
- Borrado de cuenta (código): `src/app/(v2)/perfil/_PrivacySection.js`, `src/app/(v2)/api/perfil/cuenta/route.js`, página pública `src/app/eliminar-cuenta/page.js`.
