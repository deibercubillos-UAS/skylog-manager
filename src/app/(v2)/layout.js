'use client';

// Skylog V2.0 — shell de navegación. Réplica visual del sidebar de v1
// (src/app/dashboard/layout.js: navy fijo, grupos contraíbles, menú de
// cuenta, barra inferior móvil) — pedido explícito del usuario: "replicar
// el frontend del main, pero que quede con las tablas de la versión 2.0".
// Solo incluye los módulos que YA existen en V2 hoy (people/accounts/
// memberships/flights/missions/duty/SMS/capacitación/aerocivil/organización)
// — nunca se fabrica un enlace a una página que V2 no ha construido
// todavía. Notificaciones y búsqueda global (v1) se omiten: dependen de
// tablas (`notifications`, etc.) que no existen en esta rama.

import { useState, useEffect, useRef, Fragment } from 'react';
import OfflineSync from './_components/OfflineSync';
import PushRegistration from './_components/PushRegistration';
import AppUpdateBanner from '@/components/AppUpdateBanner';
import CommandPalette from './_components/CommandPalette';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { OnboardingTour } from './_components/OnboardingTour';
import NotificationBell from './_components/NotificationBell';
import { isPlayApp } from '@/lib/v2/playApp';
import { CENTRO_DE_CONTROL_ACTIVO } from '@/lib/v2/featureFlags';
import { fetchDutyContext, pickOrganizationId, setSelectedOrganizationId } from '@/lib/v2/dutyContextClient';

const ROLE_LABELS = {
  admin: 'Gerente General',
  superadmin: 'Superadmin',
  jefe_pilotos: 'Jefe de Pilotos',
  gerente_sms: 'Gerente SMS',
  piloto: 'Piloto',
};

// group: solo agrupa visualmente el sidebar (mismos 3 grupos que v1:
// Operación / Flota & Equipo / Documentación). perm: id de la matriz de permisos (docs/skylog-v2/70); oculta el
// enlace si el rol no tiene ese permiso — antes `managerOnly` para rol `piloto` — mismo patrón `pilotHidden` de v1
// (dashboard/layout.js), aplicado solo a los 3 módulos cuya página
// completa ya bloquea a un no-gestor con "Solo un gestor puede..."
// (Reportes, Proveedores, Reporte Mensual SMS — verificado en código,
// no supuesto). El resto de módulos son de solo lectura para piloto
// (sin botones de crear/editar) pero SÍ tienen contenido real que
// mostrarle, así que permanecen visibles para todos los roles.
const NAV_LINKS = [
  { name: 'Dashboard', icon: 'dashboard', href: '/inicio', group: 'Operación' },
  ...(CENTRO_DE_CONTROL_ACTIVO ? [{ name: 'Centro de Control', icon: 'hub', href: '/operacion/centro-de-control', group: 'Operación' }] : []),
  { name: 'Bitácora', icon: 'menu_book', href: '/operacion/bitacora', group: 'Operación' },
  { name: 'Programación', icon: 'event_available', href: '/operacion/programacion', group: 'Operación' },
  { name: 'Despacho', icon: 'rocket_launch', href: '/operacion/despacho', group: 'Operación' },
  { name: 'Meteorología', icon: 'partly_cloudy_day', href: '/operacion/meteorologia', group: 'Operación' },
  { name: 'Tiempo de servicio', icon: 'schedule', href: '/operacion/duty', group: 'Operación' },
  { name: 'Emergencias', icon: 'emergency', href: '/emergencias', group: 'Operación' },
  { name: 'Aeronaves', icon: 'flight', href: '/flota', group: 'Flota & Equipo' },
  { name: 'Baterías y Componentes', icon: 'battery_full', href: '/flota/baterias', group: 'Flota & Equipo' },
  { name: 'Tripulación', icon: 'groups', href: '/flota/tripulacion', group: 'Flota & Equipo', perm: 'K1' },
  { name: 'Mantenimiento', icon: 'build', href: '/flota/mantenimiento', group: 'Flota & Equipo' },
  { name: 'Existencias de equipo', icon: 'inventory_2', href: '/flota/equipo', group: 'Flota & Equipo', perm: 'M1' },
  { name: 'ETA', icon: 'dns', href: '/flota/eta', group: 'Flota & Equipo', perm: 'N1' },
  // SMS lista cada módulo real como enlace directo en vez de un solo enlace
  // a /sms (hub con tarjetas) — mismo criterio ya aplicado a Operación
  // (ver comentario en `operacion/layout.js`): el sidebar permanente ya
  // resuelve la navegación, una franja de pestañas interna duplicaría el
  // mismo camino. /sms sigue existiendo (como /operacion), solo deja de
  // estar en el sidebar.
  // MSMS y Capacitación SMS ocultas del sidebar a pedido del usuario
  // (2026-10-01) — mismo criterio que Expediente Aerocivil abajo: la página
  // sigue intacta, solo se quita el enlace. MSMS: ya existe "Manuales"
  // (publica ahí, decisión 135/146). Capacitación SMS: ya existe
  // "Capacitación" en Documentación (decisión 149, mismo tipo de duplicidad).
  // Gobernanza se eliminó (2026-11-27): la política y la designación del GSO
  // viven ahora en «Objetivos SMS» (pestañas Políticas y Gerente SMS).
  { name: 'Objetivos SMS', icon: 'flag', href: '/sms/objetivos', group: 'SMS', perm: 'O1' },
  { name: 'Matriz de peligros', icon: 'shield', href: '/sms/matriz-peligros', group: 'SMS', perm: 'P1' },
  { name: 'Tarjeta de riesgo', icon: 'warning', href: '/sms/riesgos', group: 'SMS', perm: 'P1' },
  { name: 'Gestión del cambio', icon: 'published_with_changes', href: '/sms/cambios', group: 'SMS', perm: 'Q1' },
  { name: 'Indicadores (SPI/KPI)', icon: 'monitoring', href: '/sms/indicadores', group: 'SMS', perm: 'R1' },
  { name: 'Mejora Continua', icon: 'fact_check', href: '/sms/mejora-continua', group: 'SMS', perm: 'S1' },
  { name: 'Reporte Mensual SMS', icon: 'summarize', href: '/sms/reporte-mensual', group: 'SMS', perm: 'T1' },
  // { name: 'MSMS', icon: 'description', href: '/sms/msms', group: 'SMS' },
  { name: 'Reportes y casos', icon: 'report', href: '/sms/reportes', group: 'SMS', perm: 'U2' },
  // { name: 'Capacitación SMS', icon: 'event_repeat', href: '/sms/capacitacion', group: 'SMS' },
  { name: 'Asistente de implantación', icon: 'checklist', href: '/sms/asistente', group: 'SMS', perm: 'V1' },
  { name: 'Mapas', icon: 'map', href: '/sms/mapas', group: 'SMS', perm: 'V6' },
  // Comités de seguridad operacional (40a-sms-comites-srb-sag.md). `committee`: además del
  // permiso de rol (V7/V8), el enlace y la pantalla se habilitan si la persona pertenece al comité.
  { name: 'Comité SRB', icon: 'gavel', href: '/sms/srb', group: 'SMS', perm: 'V7', committee: 'srb' },
  { name: 'Comité SAG', icon: 'diversity_3', href: '/sms/sag', group: 'SMS', perm: 'V8', committee: 'sag' },
  { name: 'Capacitación', icon: 'school', href: '/capacitacion', group: 'Documentación', perm: 'W1' },
  { name: 'Listas de Chequeo', icon: 'checklist', href: '/listas-de-chequeo', group: 'Documentación', perm: 'X1' },
  { name: 'Proveedores', icon: 'storefront', href: '/proveedores', group: 'Documentación', perm: 'Y1' },
  { name: 'Pólizas', icon: 'verified_user', href: '/polizas', group: 'Documentación', perm: 'Z1' },
  { name: 'Importar desde Excel', icon: 'upload_file', href: '/organizacion/importar', group: 'Documentación', perm: 'AB2' },
  { name: 'Registro de acciones', icon: 'history', href: '/organizacion/registro', group: 'Documentación', perm: 'AB3' },
  { name: 'Formatos', icon: 'summarize', href: '/reportes', group: 'Documentación', perm: 'AC1' },
  { name: 'Manuales', icon: 'library_books', href: '/manuales', group: 'Documentación', perm: 'AA1' },
  // Cotizaciones: NO va en el menú a propósito (acceso solo escribiendo /cotizaciones).
  // Expediente Aerocivil oculto a pedido del usuario (2026-09-30) — la página
  // /aerocivil sigue intacta, solo se quita el enlace del sidebar.
  // { name: 'Expediente Aerocivil', icon: 'flight_takeoff', href: '/aerocivil', group: 'Documentación' },
];

// SMS sale de Documentación a su propio grupo exclusivo (2026-09-30, a
// pedido del usuario) — es el único módulo normativo con requisitos de
// implantación propios (RAC 219) y 4 submódulos reales (riesgos/
// indicadores/reportes/asistente), suficiente peso para no quedar
// mezclado entre Proveedores/Reportes/Manuales.
const NAV_GROUPS = ['Operación', 'Flota & Equipo', 'SMS', 'Documentación'];

// Un color de acento distinto por grupo — antes todo el sidebar usaba solo
// naranja de marca para el estado activo; variar el color por grupo ayuda a
// escanear visualmente en qué sección se está (pedido del usuario: "agrega
// los nuevos colores para que sea mejor en el UX"). SMS en rojo — mismo
// acento que ya usan sus propias tarjetas internas (riesgos/alertas).
const GROUP_COLORS = {
  Operación: { active: 'bg-primary shadow-primary-900/20', dot: 'bg-primary-400' },
  'Flota & Equipo': { active: 'bg-sky-500 shadow-sky-900/20', dot: 'bg-sky-400' },
  SMS: { active: 'bg-red-500 shadow-red-900/20', dot: 'bg-red-400' },
  Documentación: { active: 'bg-violet-500 shadow-violet-900/20', dot: 'bg-violet-400' },
};

// Pantallas que existen pero no tienen enlace en el menú: igual se protegen con su permiso de la matriz, para que
// escribir la dirección a mano no abra algo que el rol no puede ver (hallazgo H-6 del plan de pruebas 75).
const HIDDEN_SCREEN_GATES = [
  { href: '/sms/msms', perm: 'V1' },
  { href: '/sms/capacitacion', perm: 'V4' },
  { href: '/sms/casos', perm: 'U2' },
  { href: '/aerocivil', perm: 'AD6' },
];

const FOOTER_LINKS = [
  { name: 'Organización', icon: 'apartment', href: '/organizacion' },
  { name: 'Suscripción', icon: 'workspace_premium', href: '/suscripcion' },
  { name: 'Mi Perfil', icon: 'account_circle', href: '/perfil' },
];

// Barra inferior móvil con botón de acción central (Despacho) elevado y más
// grande — pedido del usuario. Dos enlaces a la izquierda, el FAB de Despacho
// en el centro, dos a la derecha. `perm` oculta el enlace si el rol no lo
// tiene (mismo `linkVisible` del sidebar); Despacho no lleva permiso, así que
// el botón central siempre queda presente y centrado aunque falte un lateral.
const BOTTOM_NAV_LEFT = [
  { name: 'Inicio', icon: 'dashboard', href: '/inicio' },
  { name: 'Bitácora', icon: 'menu_book', href: '/operacion/bitacora' },
];
const BOTTOM_NAV_CENTER = { name: 'Despacho', icon: 'rocket_launch', href: '/operacion/despacho' };
// Reportes no navega directo: abre un selector (MOR / VOR) y recién ahí lleva al
// formulario correspondiente (/sms/reportes?tipo=…). `perm: U2` = puede reportar.
const BOTTOM_NAV_RIGHT = [
  { name: 'Reportes', icon: 'warning', action: 'report', activeHref: '/reportar', perm: 'U2' },
  { name: 'Meteorología', icon: 'partly_cloudy_day', href: '/operacion/meteorologia' },
];

// Tipos de reporte del selector. Cada uno lleva al enlace público configurado
// (/reportar/<token>); el estado activo/inactivo lo resuelve /api/sms/report-links.
const REPORT_TYPES = [
  {
    key: 'mor',
    title: 'MOR — Reporte obligatorio',
    desc: 'Mandatory Occurrence Report. Sucesos de notificación obligatoria ante la Aerocivil.',
    icon: 'priority_high',
    onCls: 'border-red-200 bg-red-50',
    tileCls: 'bg-red-500',
  },
  {
    key: 'vor',
    title: 'VOR — Reporte voluntario',
    desc: 'Voluntary Occurrence Report. Peligros y observaciones, de forma voluntaria y confidencial.',
    icon: 'volunteer_activism',
    onCls: 'border-sky-200 bg-sky-50',
    tileCls: 'bg-sky-500',
  },
];
const REPORT_TYPE_SHORT = { mor: 'MOR', vor: 'VOR' };

export default function V2Layout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [reportPickerOpen, setReportPickerOpen] = useState(false); // selector MOR/VOR de la barra inferior
  const [reportLinks, setReportLinks] = useState(null); // { mor:{token}|null, vor:{token}|null } — null mientras carga
  const [reportLinksError, setReportLinksError] = useState(false);
  const [context, setContext] = useState(null);
  const [organizationId, setOrganizationId] = useState('');
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [switchingOrg, setSwitchingOrg] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [playApp, setPlayApp] = useState(false); // app de Google Play: sin pagos ni enlaces a pagar
  useEffect(() => setPlayApp(isPlayApp()), []);
  const [billingNotice, setBillingNotice] = useState(null); // aviso de suscripción para el Gerente General
  const accountMenuRef = useRef(null);

  useEffect(() => {
    setSidebarOpen(window.innerWidth >= 1024);
  }, []);

  // ⌘K / Ctrl+K abre la paleta de comandos desde cualquier pantalla.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('bitafly_v2_sidebar_collapsed') || '{}');
      setCollapsedGroups(stored);
    } catch {
      // preferencia inválida — se ignora, todos quedan expandidos
    }
  }, []);

  useEffect(() => {
    fetchDutyContext()
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        // Segundo factor pendiente (el usuario activó TOTP y la sesión aún es aal1): verificar antes de ver la app.
        if (data.mfaRequired) {
          window.location.href = '/verificacion?next=' + encodeURIComponent(window.location.pathname + window.location.search);
          return;
        }
        // Sesión sin persona (entró con Google y no completó el registro): se le pide completarlo.
        if (data.personId === null) {
          window.location.href = '/registro/completar';
          return;
        }
        // Cuenta solo de socio (sin organización): su casa es el panel de socio.
        if ((data.organizations || []).length === 0 && data.isPartner) {
          window.location.href = '/socio';
          return;
        }
        // Sin organización activa (p. ej. pidió unirse por NIT y un gestor aún no la aprueba): pantalla de espera.
        if ((data.organizations || []).length === 0) {
          window.location.href = '/solicitud-pendiente';
          return;
        }
        setContext(data);
        setOrganizationId((prev) => prev || pickOrganizationId(data));
      })
      .catch(() => {});
  }, []);

  // Integrante solo-comité (rol `comite`): su casa es la sección de su comité. Se le lleva ahí
  // desde cualquier otra pantalla de la app, salvo su propio perfil (40a-sms-comites-srb-sag.md).
  useEffect(() => {
    if (!context || !organizationId) return;
    const org = context.organizations?.find((o) => o.id === organizationId);
    if (org?.role !== 'comite') return;
    const homes = (org.committees || []).map((c) => `/sms/${c}`);
    const allowed = [...homes, '/perfil'];
    const ok = allowed.some((p) => pathname === p || pathname.startsWith(p + '/'));
    if (!ok && homes[0]) window.location.href = homes[0];
  }, [context, organizationId, pathname]);

  useEffect(() => {
    setSidebarOpen(false);
    setAccountMenuOpen(false);
    setReportPickerOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handler(e) {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) setAccountMenuOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  function toggleGroup(group) {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [group]: !prev[group] };
      try {
        localStorage.setItem('bitafly_v2_sidebar_collapsed', JSON.stringify(next));
      } catch {
        // no-op
      }
      return next;
    });
  }

  // Aviso de suscripción (vence pronto, venció o «activa tu pago con Wompi» si viene de ePayco). Solo lo ve quien administra la organización.
  useEffect(() => {
    if (!organizationId) return;
    let alive = true;
    fetch(`/api/suscripcion/aviso?organizationId=${organizationId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive) setBillingNotice(d && d.notice?.level !== 'none' ? d : null); })
      .catch(() => {});
    return () => { alive = false; };
  }, [organizationId]);

  const currentOrg = context?.organizations?.find((o) => o.id === organizationId);
  const permissions = currentOrg?.permissions || {};
  const isManager = permissions['C6'] === 'edit'; // enviar anuncios
  // Comités SMS (SRB/SAG) de la persona en la organización activa (40a-sms-comites-srb-sag.md).
  const committees = currentOrg?.committees || [];
  const inCommittee = (c) => !!c && committees.includes(c);
  // Integrante solo-comité: su rol no da permisos de la matriz; solo ve la sección de su comité.
  const isCommitteeOnly = currentOrg?.role === 'comite';
  // Pantalla actual según el menú (la coincidencia más larga): si el rol no tiene ni el permiso de verla, no se muestra
  // el contenido aunque se escriba la dirección a mano (el menú solo oculta el enlace).
  const currentLink = NAV_LINKS.filter((l) => pathname === l.href || pathname.startsWith(l.href + '/')).sort((a, b) => b.href.length - a.href.length)[0];
  const hiddenGate = pathname === '/sms' ? { perm: 'V1' } : HIDDEN_SCREEN_GATES.find((g) => pathname === g.href || pathname.startsWith(g.href + '/'));
  const gatePerm = currentLink?.perm || hiddenGate?.perm;
  // La pantalla se bloquea si el rol no tiene el permiso, SALVO que sea una sección de comité y la persona pertenezca a él.
  const screenBlocked = !!currentOrg && !!gatePerm && (permissions[gatePerm] || 'none') === 'none' && !inCommittee(currentLink?.committee);
  // Un enlace es visible si el rol tiene el permiso o si la persona pertenece a ese comité. El integrante solo-comité
  // solo ve los enlaces de su(s) comité(s): nada más del sistema.
  const linkVisible = (l) =>
    isCommitteeOnly
      ? inCommittee(l.committee)
      : (!l.perm || (permissions[l.perm] || 'none') !== 'none') || inCommittee(l.committee);
  const isSuperadmin = !!context?.organizations?.some((o) => o.role === 'superadmin');
  const role = currentOrg?.role;
  const displayRole = ROLE_LABELS[role] || role || '—';
  const initials = (context?.fullName || context?.organizations?.[0]?.name || '?')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  // Cambiar de organización activa — misma UX que v1 (recarga completa a
  // /inicio para que todo el contexto quede consistente con la nueva org).
  async function handleSwitchOrg(orgId) {
    if (switchingOrg || orgId === organizationId) {
      setAccountMenuOpen(false);
        return;
    }
    setSwitchingOrg(true);
    setSelectedOrganizationId(orgId);
    setOrganizationId(orgId);
    setAccountMenuOpen(false);
    setSwitchingOrg(false);
  }

  function handleLogout() {
    supabase.auth.signOut().then(() => {
      window.location.href = '/login';
    });
  }

  // Abre el selector MOR/VOR y consulta qué enlaces públicos están activos (para redirigir al formulario correcto).
  function openReportPicker() {
    setReportPickerOpen(true);
    setReportLinks(null);
    setReportLinksError(false);
    if (!organizationId) {
      setReportLinksError(true);
      return;
    }
    fetch(`/api/sms/report-links?organizationId=${organizationId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('fetch'))))
      .then((d) => setReportLinks(d.links || { mor: null, vor: null }))
      .catch(() => setReportLinksError(true));
  }

  // Navega al formulario público del tipo pedido, si tiene enlace activo.
  function goReport(type) {
    const link = reportLinks?.[type];
    if (!link) return;
    setReportPickerOpen(false);
    router.push(`/reportar/${link.token}`);
  }

  // Cotizaciones: pantalla completa, sin el shell del app (barra lateral/superior).
  // Se ve como una herramienta aparte (estilo Siigo). Acceso solo por URL.
  if (pathname === '/cotizaciones') return children;

  return (
    <div className="flex h-screen bg-[#f8f6f6] font-sans overflow-hidden text-left">
      <OnboardingTour />
      {/* ── SIDEBAR ───────────────────────────────────────────────────── */}
      <aside
        className={`fixed inset-y-0 left-0 z-[250] w-64 bg-gradient-to-b from-navy via-navy to-[#0f1420] text-white flex flex-col transition-transform duration-300 ease-in-out border-r border-white/5 ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <Link prefetch={false} href="/inicio" className="flex items-center gap-3 px-5 py-4 border-b border-white/5 shrink-0 hover:bg-white/5 transition-colors group">
          {currentOrg?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={currentOrg.logoUrl}
              alt={currentOrg.name}
              className="size-9 rounded-xl object-contain bg-white shrink-0 shadow-lg shadow-primary-900/30 p-1"
            />
          ) : (
            <div className="size-9 bg-primary rounded-xl flex items-center justify-center shrink-0 shadow-lg shadow-primary-900/30 group-hover:bg-primary-500 transition-colors">
              <span className="material-symbols-outlined text-white text-lg">flight</span>
            </div>
          )}
          <div className="min-w-0">
            <p className="font-brand italic text-sm font-black text-white leading-none tracking-tight">BitaFly</p>
            <p className="text-xs text-primary-300 font-bold mt-0.5 truncate">{currentOrg?.name || 'Mi organización'}</p>
          </div>
        </Link>

        <nav aria-label="Menú lateral" className="flex-1 p-3 space-y-3 mt-2 overflow-y-auto">
          {NAV_GROUPS.map((group) => {
            const groupLinks = NAV_LINKS.filter((l) => l.group === group && linkVisible(l));
            if (!groupLinks.length) return null;
            const isCollapsed = !!collapsedGroups[group];
            const groupColor = GROUP_COLORS[group] || GROUP_COLORS.Operación;
            return (
              <div key={group} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => toggleGroup(group)}
                  aria-expanded={!isCollapsed}
                  className="w-full flex items-center justify-between px-4 pb-1 text-[10px] font-black text-navy-300 uppercase tracking-widest hover:text-navy-100 transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${groupColor.dot}`} />
                    {group}
                  </span>
                  <span className="material-symbols-outlined text-sm shrink-0">{isCollapsed ? 'expand_more' : 'expand_less'}</span>
                </button>
                {!isCollapsed &&
                  groupLinks.map((link) => {
                    // Comparación exacta, no por prefijo: con `startsWith`,
                    // "/flota" (Aeronaves) también se marcaría activo en
                    // "/flota/baterias" (Baterías y Componentes) — mismo
                    // problema que ya evitaba el caso especial de "/inicio".
                    const isActive = pathname === link.href;
                    return (
                      <Link
                        prefetch={false}
                        key={link.href}
                        href={link.href}
                        className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all active:scale-95 ${
                          isActive ? `${groupColor.active} text-white shadow-lg` : 'text-navy-300 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        <span className="material-symbols-outlined text-lg shrink-0">{link.icon}</span>
                        <span className="flex-1 truncate">{link.name}</span>
                      </Link>
                    );
                  })}
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/5 bg-black/10 space-y-1 shrink-0">
          <div ref={accountMenuRef} className="relative pt-1">
            {accountMenuOpen && (
              <div className="absolute left-0 right-0 bottom-full mb-2 bg-[#242c3a] border border-white/10 rounded-2xl p-2 shadow-2xl z-30 space-y-0.5">
                {[...FOOTER_LINKS, ...(context?.isPartner ? [{ name: 'Panel de socio', icon: 'storefront', href: '/socio' }] : []), ...(context?.organizations?.some((o) => ['admin', 'superadmin'].includes(o.role)) ? [{ name: 'Crear otra organización', icon: 'add_business', href: '/organizacion/nueva' }] : []), ...(isSuperadmin ? [{ name: 'Plataforma', icon: 'admin_panel_settings', href: '/admin/plataforma' }, { name: 'Socios (plataforma)', icon: 'handshake', href: '/admin/socios' }] : [])].map((link) => (
                  <Link
                    prefetch={false}
                    key={link.href}
                    href={link.href}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all ${
                      pathname === link.href ? 'text-primary-300 bg-white/5' : 'text-navy-200 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <span className="material-symbols-outlined text-base shrink-0">{link.icon}</span>
                    {link.name}
                  </Link>
                ))}
                {context?.organizations?.length > 1 && (
                  <>
                    <div className="h-px bg-white/10 my-1 mx-1" />
                    <p className="px-3 pt-1 pb-1 text-[9.5px] font-black uppercase tracking-widest text-navy-300">Cambiar de organización</p>
                    {context.organizations.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => handleSwitchOrg(o.id)}
                        disabled={switchingOrg}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition-all disabled:opacity-50 ${
                          o.id === organizationId ? 'text-primary-300 bg-white/5' : 'text-navy-200 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <span className="material-symbols-outlined text-base shrink-0">{o.id === organizationId ? 'radio_button_checked' : 'radio_button_unchecked'}</span>
                        <span className="truncate flex-1 text-left">{o.name}</span>
                      </button>
                    ))}
                  </>
                )}
                <div className="h-px bg-white/10 my-1 mx-1" />
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold text-red-400 hover:bg-red-500/10 transition-all"
                >
                  <span className="material-symbols-outlined text-base">logout</span>
                  Cerrar sesión
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setAccountMenuOpen((v) => !v)}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/5 transition-colors"
            >
              <div className="size-9 rounded-full bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center shrink-0 ring-2 ring-white/10">
                <span className="text-xs font-black text-white">{initials}</span>
              </div>
              <div className="min-w-0 flex-1 text-left">
                <p className="text-xs font-black text-white truncate leading-none">{context?.fullName || 'Mi cuenta'}</p>
                <p className="text-xs font-bold text-navy-300 truncate mt-0.5">{displayRole}</p>
              </div>
              <span className="material-symbols-outlined text-lg text-navy-300 shrink-0">{accountMenuOpen ? 'expand_more' : 'expand_less'}</span>
            </button>
          </div>
        </div>
      </aside>

      {isSidebarOpen && (
        <div
          role="button"
          aria-label="Cerrar menú"
          tabIndex={0}
          className="fixed inset-0 bg-black/60 z-[240] lg:hidden cursor-pointer"
          onClick={() => setSidebarOpen(false)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSidebarOpen(false)}
        />
      )}

      {/* ── CONTENIDO PRINCIPAL ──────────────────────────────────────────── */}
      <main className={`flex-1 flex flex-col overflow-hidden min-h-0 transition-all duration-300 ${isSidebarOpen ? 'lg:ml-64' : 'lg:ml-0'}`}>
        <header
          className="min-h-[3.5rem] lg:min-h-[4rem] bg-white border-b border-navy-100 flex items-center justify-between px-3 md:px-6 lg:px-8 shrink-0 sticky top-0 z-[100]"
          style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
        >
          <div className="flex items-center gap-2 md:gap-3 overflow-hidden">
            <button
              type="button"
              onClick={() => setSidebarOpen(!isSidebarOpen)}
              className="size-10 lg:size-11 flex items-center justify-center rounded-xl bg-navy-50 text-navy-500 hover:bg-navy-100 active:scale-95 transition-all shrink-0"
              aria-label="Abrir menú"
            >
              <span className="material-symbols-outlined text-xl leading-none">{isSidebarOpen ? 'menu_open' : 'menu'}</span>
            </button>

            <div className="text-left truncate">
              <p className="hidden lg:block text-xs font-black text-navy-300 uppercase leading-none tracking-widest">Organización</p>
              <h2 className="text-sm font-black text-navy uppercase truncate max-w-[140px] sm:max-w-xs">{currentOrg?.name || 'Individual'}</h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="ml-auto mr-2 md:mr-3 h-10 lg:h-11 px-3 flex items-center gap-2 rounded-xl bg-navy-50 text-navy-400 hover:bg-navy-100 active:scale-95 transition-all shrink-0"
            aria-label="Buscar y ejecutar comandos"
          >
            <span className="material-symbols-outlined text-xl leading-none">search</span>
            <span className="hidden md:inline text-xs font-semibold">Buscar</span>
            <kbd className="hidden lg:inline text-[10px] font-bold text-navy-300 border border-navy-200 rounded px-1.5 py-0.5">Ctrl K</kbd>
          </button>

          {organizationId && context?.personId && <NotificationBell organizationId={organizationId} personId={context.personId} canAnnounce={isManager} />}

          <Link prefetch={false} href="/perfil" className="flex items-center gap-2 md:gap-3 border-l border-navy-100 pl-2 md:pl-3 lg:pl-5 group hover:opacity-80 transition-all">
            <div className="hidden lg:block text-right">
              <p className="text-xs font-black text-navy leading-none group-hover:text-primary-600 transition-colors">{context?.fullName || 'Mi cuenta'}</p>
              <p className="text-xs font-bold text-primary-500 uppercase mt-0.5">{displayRole}</p>
            </div>
            <div className="size-9 lg:size-10 rounded-full bg-gradient-to-br from-primary-400 to-primary-600 flex items-center justify-center shrink-0">
              <span className="text-xs font-black text-white">{initials}</span>
            </div>
          </Link>
        </header>

        {currentOrg?.readOnly && pathname !== '/suscripcion' && (
          <div role="status" className="shrink-0 px-3 md:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm bg-red-50 text-red-800 border-b border-red-100">
            <p className="min-w-0">
              <b>Organización en solo lectura.</b>{' '}
              <span className="hidden sm:inline">
                {playApp
                  ? 'El plan de la organización venció: puedes consultar todo, pero no registrar ni modificar. Consulta con el administrador de tu cuenta.'
                  : permissions['AE3'] === 'edit'
                  ? 'El plan venció hace más de 7 días: puedes consultar todo, pero no registrar ni modificar hasta renovar el pago.'
                  : 'El plan venció: puedes consultar todo, pero no registrar ni modificar. Pídele al Gerente General que renueve el pago.'}
              </span>
            </p>
            {permissions['AE3'] === 'edit' && !playApp && (
              <Link
                prefetch={false}
                href={`/suscripcion?${new URLSearchParams({ ...(billingNotice?.plan && billingNotice.plan !== 'enterprise' ? { plan: billingNotice.plan } : {}), billing: billingNotice?.billing || 'monthly', pagar: '1' })}`}
                className="shrink-0 min-h-[44px] md:min-h-0 inline-flex items-center px-4 py-2 rounded-xl bg-primary text-white text-xs font-black uppercase tracking-wide hover:bg-primary-600"
              >
                Pagar ahora
              </Link>
            )}
          </div>
        )}

        {billingNotice && !currentOrg?.readOnly && pathname !== '/suscripcion' && (
          <div role="status" className={`shrink-0 px-3 md:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm ${billingNotice.notice.level === 'expired' ? 'bg-red-50 text-red-800 border-b border-red-100' : 'bg-amber-50 text-amber-900 border-b border-amber-100'}`}>
            <p className="min-w-0"><b>{billingNotice.notice.title}.</b> {!playApp && <span className="hidden sm:inline">{billingNotice.notice.message}</span>}</p>
            {!playApp && <Link
              prefetch={false}
              href={`/suscripcion?${new URLSearchParams({ ...(billingNotice.plan && billingNotice.plan !== 'enterprise' ? { plan: billingNotice.plan } : {}), billing: billingNotice.billing || 'monthly', pagar: '1' })}`}
              className="shrink-0 min-h-[44px] md:min-h-0 inline-flex items-center px-4 py-2 rounded-xl bg-primary text-white text-xs font-black uppercase tracking-wide hover:bg-primary-600"
            >
              {billingNotice.notice.cta}
            </Link>}
          </div>
        )}

        <div
          className="flex-1 overflow-y-auto min-h-0 p-3 md:p-4 lg:p-6 pb-[max(6rem,calc(3rem+env(safe-area-inset-bottom,8px)+1rem))] lg:pb-6"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <OfflineSync />
          <PushRegistration />
          <AppUpdateBanner />
          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            organizationId={organizationId}
            permissions={permissions}
            links={[...NAV_LINKS.filter(linkVisible), ...FOOTER_LINKS.map((l) => ({ ...l, group: 'Cuenta' }))]}
          />
          {screenBlocked ? (
            <div className="bg-white rounded-2xl border border-navy-100 p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-navy">Esta sección no está disponible para tu rol.</p>
              <p className="text-xs text-navy-400">Si crees que debería estarlo, pídele al Gerente General de tu organización que revise tus permisos.</p>
            </div>
          ) : (
            // `key`: al cambiar de organización la pantalla se vuelve a montar y carga los datos de la elegida.
            <Fragment key={organizationId}>{children}</Fragment>
          )}
        </div>
      </main>

      {/* ── SELECTOR MOR/VOR — hoja inferior desde el botón "Reportes" ─────── */}
      {reportPickerOpen && (
        <div className="lg:hidden fixed inset-0 z-[300]" role="dialog" aria-modal="true" aria-label="Elegir tipo de reporte">
          <button
            type="button"
            aria-label="Cerrar"
            className="absolute inset-0 bg-black/50"
            onClick={() => setReportPickerOpen(false)}
          />
          <div
            className="absolute bottom-0 left-0 right-0 bg-white rounded-t-3xl p-5 shadow-2xl animate-[slideUp_0.2s_ease-out]"
            style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 8px))' }}
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-navy-200" />
            <p className="text-sm font-black text-navy uppercase tracking-wide">Nuevo reporte de seguridad</p>
            <p className="text-xs text-navy-400 mt-0.5 mb-4">Elige qué tipo de reporte quieres diligenciar.</p>

            {reportLinksError ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm font-bold text-amber-800 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-lg">error</span> No se pudo verificar los formularios.
                </p>
                <button type="button" onClick={openReportPicker} className="mt-3 text-xs font-black text-amber-800 underline">Reintentar</button>
              </div>
            ) : reportLinks === null ? (
              <div className="space-y-2.5">
                <div className="h-[72px] rounded-2xl bg-navy-50 animate-pulse" />
                <div className="h-[72px] rounded-2xl bg-navy-50 animate-pulse" />
              </div>
            ) : (() => {
              const activeTypes = REPORT_TYPES.map((t) => t.key).filter((k) => reportLinks[k]);
              if (activeTypes.length === 0) {
                const canConfig = ['gerente_sms', 'admin', 'superadmin'].includes(role);
                return (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <p className="text-sm font-bold text-amber-800 flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-lg">info</span> Aún no hay un formulario de reporte publicado.
                    </p>
                    <p className="mt-1 text-xs text-amber-700">
                      {canConfig
                        ? 'Actívalo en «Reportes y casos» → Enlaces públicos y vuelve a intentarlo.'
                        : 'Pídele al Gerente SMS que active el formulario MOR o VOR de tu organización.'}
                    </p>
                    {canConfig && (
                      <button
                        type="button"
                        onClick={() => { setReportPickerOpen(false); router.push('/sms/reportes'); }}
                        className="mt-3 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 text-white text-xs font-black active:scale-95 transition-all"
                      >
                        <span className="material-symbols-outlined text-base">settings</span> Ir a configurar
                      </button>
                    )}
                  </div>
                );
              }
              return (
                <div className="space-y-2.5">
                  {REPORT_TYPES.map((t) => {
                    const active = !!reportLinks[t.key];
                    if (active) {
                      return (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => goReport(t.key)}
                          className={`w-full flex items-center gap-3 p-4 rounded-2xl border text-left active:scale-95 transition-all ${t.onCls}`}
                        >
                          <span className={`flex items-center justify-center size-11 rounded-xl text-white shrink-0 ${t.tileCls}`}>
                            <span className="material-symbols-outlined">{t.icon}</span>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-black text-navy">{t.title}</span>
                            <span className="block text-xs text-navy-500">{t.desc}</span>
                          </span>
                          <span className="material-symbols-outlined text-navy-300 shrink-0">chevron_right</span>
                        </button>
                      );
                    }
                    // Inactivo: informa y recomienda el tipo activo.
                    const rec = activeTypes[0];
                    return (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => goReport(rec)}
                        className="w-full flex items-center gap-3 p-4 rounded-2xl border border-navy-100 bg-navy-50 text-left active:scale-95 transition-all"
                      >
                        <span className="flex items-center justify-center size-11 rounded-xl bg-navy-200 text-navy-500 shrink-0">
                          <span className="material-symbols-outlined">block</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-black text-navy-500">{t.title}</span>
                          <span className="block text-xs text-navy-400">
                            No está configurado. Abre el formulario <b>{REPORT_TYPE_SHORT[rec]}</b>, que sí está activo.
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })()}

            <button
              type="button"
              onClick={() => setReportPickerOpen(false)}
              className="mt-4 w-full py-3 rounded-2xl text-sm font-black text-navy-500 bg-navy-50 active:scale-95 transition-all"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* ── BARRA INFERIOR FLOTANTE — solo mobile ────────────────────────── */}
      <div
        className="lg:hidden fixed bottom-0 left-0 right-0 z-[200] px-3 pointer-events-none"
        style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 8px))' }}
      >
        <nav
          aria-label="Navegación principal"
          className="pointer-events-auto relative mx-auto max-w-md bg-white/95 backdrop-blur border border-navy-100 rounded-[28px] shadow-[0_8px_30px_rgba(0,0,0,0.18)]"
        >
          <div className="relative flex items-stretch h-16 px-1">
            <div className="flex-1 flex">
              {BOTTOM_NAV_LEFT.filter(linkVisible).map((l) => (
                <BottomNavItem key={l.href} href={l.href} icon={l.icon} label={l.name} active={l.href === '/inicio' ? pathname === '/inicio' : pathname.startsWith(l.href)} />
              ))}
            </div>

            {/* Hueco reservado para el botón central flotante */}
            <div className="w-16 shrink-0" aria-hidden="true" />

            <div className="flex-1 flex">
              {BOTTOM_NAV_RIGHT.filter(linkVisible).map((l) =>
                l.action === 'report' ? (
                  <BottomNavItem
                    key={l.name}
                    icon={l.icon}
                    label={l.name}
                    active={pathname.startsWith(l.activeHref)}
                    onClick={openReportPicker}
                  />
                ) : (
                  <BottomNavItem key={l.href} href={l.href} icon={l.icon} label={l.name} active={pathname.startsWith(l.href)} />
                )
              )}
            </div>

            {/* FAB central — Despacho, elevado sobre la barra flotante */}
            <Link
              prefetch={false}
              href={BOTTOM_NAV_CENTER.href}
              aria-label={BOTTOM_NAV_CENTER.name}
              className="absolute left-1/2 -translate-x-1/2 -top-7 flex flex-col items-center"
            >
              {(() => {
                const active = pathname.startsWith(BOTTOM_NAV_CENTER.href);
                return (
                  <>
                    <span
                      className={`flex items-center justify-center size-16 rounded-full ring-4 ring-white transition-all active:scale-90 ${
                        active
                          ? 'bg-primary-600 shadow-xl shadow-primary-900/40'
                          : 'bg-primary shadow-lg shadow-primary-900/30'
                      }`}
                    >
                      <span className="material-symbols-outlined text-white text-[30px] leading-none">{BOTTOM_NAV_CENTER.icon}</span>
                    </span>
                    <span className={`mt-0.5 text-[10px] font-black uppercase tracking-tight leading-none ${active ? 'text-primary' : 'text-navy-400'}`}>
                      {BOTTOM_NAV_CENTER.name}
                    </span>
                  </>
                );
              })()}
            </Link>
          </div>
        </nav>
      </div>
    </div>
  );
}

// Ítem de la barra inferior. Con `href` navega (Link); con `onClick` actúa como
// botón (p. ej. "Reportes", que abre el selector MOR/VOR en vez de navegar).
function BottomNavItem({ href, icon, label, active, onClick }) {
  const cls = `relative flex-1 flex flex-col items-center justify-center gap-0.5 transition-all active:scale-90 ${active ? 'text-primary' : 'text-navy-300'}`;
  const inner = (
    <>
      <span className="material-symbols-outlined text-xl leading-none">{icon}</span>
      <span className="text-[10px] font-black uppercase tracking-tight leading-none">{label}</span>
      {active && <span className="absolute top-0 h-0.5 w-8 bg-primary rounded-full" />}
    </>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cls}>
        {inner}
      </button>
    );
  }
  return (
    <Link prefetch={false} href={href} className={cls}>
      {inner}
    </Link>
  );
}
