'use client';

// Skylog V2.0 — Reportes: hub de descargas en PDF, a pedido explícito del
// usuario ("ahora creemos la sección de reportes"). Verificado contra
// `19-registros-obligatorios.md` (las 29 obligaciones de RAC 100 §100.535)
// — se agregaron Tiempos de Servicio (§100.540, obligación 10-11),
// Programación y Autorizaciones (expediente + análisis de riesgos,
// obligación 24-25) y ETA (Apéndice 1 §2.1), y se ampliaron Flota
// (firmware, obligación 7) y Mantenimiento (programa por modelo,
// obligación 3) — todo sobre datos que YA existen en V2. Deliberadamente
// SIN los formatos que siguen sin datos reales detrás (SPI, GAP, Manuales,
// VOR/MOR, Reporte Mensual, certificación anual de horas, retención de 5
// años) — documentado, no fabricado.
import { useCallback, useEffect, useState } from 'react';
import { SectionHero } from '../_components/SectionHero';
import { Button } from '@skylog/ui';
import { TRAINING_TYPES, TRAINING_TYPE_LABELS } from '@/lib/v2/training';
import { resolveReportFormat, effectiveFormFields, UAS_EVENT_OPTIONS, REPORT_SEVERITY_LEVELS } from '@skylog/domain';
import {
  generateAircraftLogbookPdf, generatePilotSummaryPdf,
  generateMaintenanceBookPdf,
  generateBatteryReportPdf,
  generateCrewReportPdf,
  generateCrewMemberFilePdf,
  generateEmergencyDirectoryPdf,
  generateOccurrenceReportPdf,
  generateAnnualSchedulePdf,
  generateTrainingReportPdf,
  generateSupplierListPdf,
  generateSupplierAuditFormPdf,
  generateDutyReportPdf,
  generateEtaReportPdf,
  generateManualAckPdf,
  generatePreflightChecklistPdf,
} from '@/lib/v2/reportGenerators';
import { fetchDutyContext, pickOrganizationId } from '@/lib/v2/dutyContextClient';

const REPORT_DEFS = [
  { key: 'bitacora_piloto', title: 'Bitácora de Vuelo del Piloto UAS', description: 'Resumen por piloto: horas totales, por aeronave y por tipo de visión (VLOS, EVLOS, BVLOS).', icon: 'assignment_ind', tile: 'bg-cyan-500 text-white', wash: 'from-cyan-50 to-white', needsPeriod: true, needsPilot: true },
  { key: 'vuelos', title: 'Bitácora de Vuelo por Aeronave', description: 'Por cada aeronave: su hoja de resumen (datos, totales acumulados y mantenimiento) y una hoja por cada vuelo del periodo (vacío = toda la flota).', icon: 'flight', tile: 'bg-primary text-white', wash: 'from-primary-50 to-white', needsPeriod: true, needsAircraft: true },
  { key: 'mantenimiento', title: 'Libro de Mantenimiento', description: 'Una hoja por registro de cada aeronave: información de falla y solución.', icon: 'build', tile: 'bg-amber-500 text-white', wash: 'from-amber-50 to-white', needsPeriod: true, needsAircraft: true },
  { key: 'baterias', title: 'Control de Baterías', description: 'Una hoja por batería: ciclos, condición y registro de uso.', icon: 'battery_full', tile: 'bg-emerald-500 text-white', wash: 'from-emerald-50 to-white', needsBattery: true },
  { key: 'expediente_tripulante', title: 'Expediente de Tripulante', description: 'Un expediente por tripulante, con foto, CIPU, contacto y contacto de emergencia, certificado médico, adiciones, documentos, horas de vuelo y exámenes.', icon: 'badge', tile: 'bg-violet-600 text-white', wash: 'from-violet-50 to-white', needsCrew: true },
  { key: 'tripulacion', title: 'Expediente General de Tripulación', description: 'La misma información de todos los tripulantes en cuadrícula, una fila por persona, para verificar al equipo de una vez.', icon: 'groups', tile: 'bg-violet-500 text-white', wash: 'from-violet-50 to-white' },
  { key: 'capacitacion', title: 'Capacitación', description: 'Evaluaciones y cumplimiento por pista.', icon: 'school', tile: 'bg-red-500 text-white', wash: 'from-red-50 to-white', needsTrainingType: true },
  { key: 'proveedores_lista', title: 'Listado de Proveedores', description: 'Proveedores inscritos: una hoja por proveedor con sus datos, certificaciones y aprobación.', icon: 'contacts', tile: 'bg-sky-600 text-white', wash: 'from-sky-50 to-white', needsSupplier: true },
  { key: 'proveedores_auditoria', title: 'Formato de Auditoría al Proveedor', description: 'Formato imprimible por proveedor con el checklist que configuró la organización (documentos, herramientas, infraestructura…).', icon: 'fact_check', tile: 'bg-sky-700 text-white', wash: 'from-sky-50 to-white', needsSupplier: true },
  { key: 'duty', title: 'Tiempos de Servicio', description: 'Registro diario por piloto — §100.540.', icon: 'schedule', tile: 'bg-indigo-500 text-white', wash: 'from-indigo-50 to-white', needsPeriod: true },
  { key: 'prevuelo', title: 'Lista de chequeo pre-vuelo', description: 'Formato imprimible con los pasos de tus listas de la categoría Prevuelo, casillas Sí / No / N/A, datos del vuelo y firmas.', icon: 'checklist', tile: 'bg-lime-600 text-white', wash: 'from-lime-50 to-white', needsChecklist: true },
  { key: 'cronograma_anual', title: 'Cronograma de programación anual', description: 'Actividades del año por mes: trae las fechas de tu cronograma de capacitación SMS y renglones libres para las demás actividades (auditorías, simulacros, comités…).', icon: 'calendar_month', tile: 'bg-teal-500 text-white', wash: 'from-teal-50 to-white', needsYear: true },
  { key: 'vor', title: 'Formato VOR (en blanco)', description: 'Reporte VOR para diligenciar a mano, con los mismos campos del formulario de tu organización (incluidas tus preguntas propias).', icon: 'campaign', tile: 'bg-amber-500 text-white', wash: 'from-amber-50 to-white', blankOnly: true },
  { key: 'mor', title: 'Formato MOR (en blanco)', description: 'Reporte MOR para diligenciar a mano, con los mismos campos del formulario de tu organización (incluidas tus preguntas propias).', icon: 'report', tile: 'bg-red-500 text-white', wash: 'from-red-50 to-white', blankOnly: true },
  { key: 'emergencias', title: 'Números de emergencia', description: 'Directorio imprimible con los números que cargó tu organización: 123, bomberos, torre de control y los que necesites. Se carga en Operación → Emergencias.', icon: 'emergency', tile: 'bg-red-600 text-white', wash: 'from-red-50 to-white' },
  { key: 'acuse_manuales', title: 'Acuse de recibo de manuales y documentación', description: 'Formato por persona con los manuales vigentes (versión y vigencia), constancia de recibo y firmas. Si ya confirmó la lectura en BitaFly, sale la fecha.', icon: 'draw', tile: 'bg-rose-500 text-white', wash: 'from-rose-50 to-white', needsMember: true },
  { key: 'eta', title: 'Equipo Tecnológico Asociado', description: 'Ficha con número RETA.', icon: 'dns', tile: 'bg-fuchsia-500 text-white', wash: 'from-fuchsia-50 to-white' },
];

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}
function monthAgoStr() {
  return new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
}

export default function ReportesPage() {
  const [context, setContext] = useState(null);
  const [organizationId, setOrganizationId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [aircraftList, setAircraftList] = useState([]);
  const [supplierList, setSupplierList] = useState([]);

  const [selectedKey, setSelectedKey] = useState(null);
  const [from, setFrom] = useState(monthAgoStr());
  const [to, setTo] = useState(todayStr());
  const [aircraftId, setAircraftId] = useState('');
  const [pilotList, setPilotList] = useState([]);
  const [pilotId, setPilotId] = useState('');
  const [batteryList, setBatteryList] = useState([]);
  const [batteryId, setBatteryId] = useState('');
  const [memberList, setMemberList] = useState([]);
  const [memberId, setMemberId] = useState('');
  const [checklistList, setChecklistList] = useState([]);
  const [checklistId, setChecklistId] = useState('');
  const [crewList, setCrewList] = useState([]);
  const [crewId, setCrewId] = useState('');
  const [year, setYear] = useState(new Date().getFullYear());
  const [supplierId, setSupplierId] = useState('');
  const [trainingType, setTrainingType] = useState(TRAINING_TYPES[0]);
  const [busy, setBusy] = useState(false);
  const [reportError, setReportError] = useState(null);

  // Código y versión de formato: los define la organización (manual de operaciones), no la RAC 100.
  const [formats, setFormats] = useState({});
  const [fmtDraft, setFmtDraft] = useState({ code: '', version: '1.0' });
  const [fmtSaving, setFmtSaving] = useState(false);
  const [fmtMsg, setFmtMsg] = useState(null);

  const currentOrg = context?.organizations?.find((o) => o.id === organizationId);
  const isManager = currentOrg?.permissions?.['AC1'] === 'edit';
  const canSee = (currentOrg?.permissions?.['AC1'] || 'none') !== 'none';

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchDutyContext();
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error cargando contexto');
        setContext(data);
        setOrganizationId(pickOrganizationId(data));
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const loadFilters = useCallback(async (orgId) => {
    if (!orgId) return;
    fetch(`/api/reportes/acuse-manuales?organizationId=${orgId}&list=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setMemberList(d?.people || []))
      .catch(() => {});
    fetch(`/api/reportes/tripulacion?organizationId=${orgId}&list=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setCrewList(d?.people || []))
      .catch(() => {});
    fetch(`/api/reportes/prevuelo?organizationId=${orgId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setChecklistList(d?.checklists || []))
      .catch(() => {});
    const [aRes, sRes, pRes, bRes] = await Promise.all([fetch(`/api/reportes/flota?organizationId=${orgId}`), fetch(`/api/proveedores/suppliers?organizationId=${orgId}`), fetch(`/api/reportes/bitacora-piloto?organizationId=${orgId}&list=1`), fetch(`/api/reportes/baterias?organizationId=${orgId}`)]);
    const aData = await aRes.json();
    const sData = await sRes.json();
    if (aRes.ok) setAircraftList(aData.aircraft || []);
    if (sRes.ok) setSupplierList(sData.suppliers || []);
    if (bRes.ok) setBatteryList((await bRes.json()).batteries || []);
    if (pRes.ok) setPilotList((await pRes.json()).pilots || []);
  }, []);

  useEffect(() => {
    if (organizationId && canSee) loadFilters(organizationId);
  }, [organizationId, canSee, loadFilters]);

  useEffect(() => {
    if (!organizationId || !canSee) return;
    (async () => {
      try {
        const res = await fetch(`/api/reportes/formatos?organizationId=${organizationId}`);
        const data = await res.json();
        if (res.ok) setFormats(data.formats || {});
      } catch {
        // sin formatos guardados: se usan los valores por defecto
      }
    })();
  }, [organizationId, canSee]);

  useEffect(() => {
    if (selectedKey) setFmtDraft(resolveReportFormat(formats, selectedKey));
    setFmtMsg(null);
  }, [selectedKey, formats]);

  async function saveFormat(key) {
    setFmtSaving(true);
    setFmtMsg(null);
    try {
      const res = await fetch('/api/reportes/formatos', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, formats: { ...formats, [key]: { code: fmtDraft.code, version: fmtDraft.version } } }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar');
      setFormats(data.formats || {});
      setFmtMsg({ ok: true, text: 'Guardado como predeterminado de tu organización' });
    } catch (e) {
      setFmtMsg({ ok: false, text: e.message });
    } finally {
      setFmtSaving(false);
    }
  }

  async function handleGenerate(def) {
    setBusy(true);
    setReportError(null);
    try {
      const orgName = currentOrg?.name;
      const logoUrl = currentOrg?.logoUrl;
      const orgNit = { nit: currentOrg?.nit || null };
      const periodLabel = `${from} a ${to}`;
      const fmt = { code: fmtDraft.code, version: fmtDraft.version };

      if (def.key === 'bitacora_piloto') {
        const qs = new URLSearchParams({ organizationId, from, to, ...(pilotId && { pilotId }) });
        const res = await fetch(`/api/reportes/bitacora-piloto?${qs}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error consultando pilotos');
        await generatePilotSummaryPdf(data.pilots, { orgName, logoUrl, format: fmt, periodLabel, org: data.org });
      } else if (def.key === 'vuelos') {
        const qs = new URLSearchParams({ organizationId, from, to, ...(aircraftId && { aircraftId }) });
        const unitsQs = new URLSearchParams({ organizationId, ...(aircraftId && { aircraftId }) });
        const [res, uRes] = await Promise.all([fetch(`/api/reportes/vuelos?${qs}`), fetch(`/api/reportes/uas?${unitsQs}`)]);
        const data = await res.json();
        const uData = await uRes.json();
        if (!res.ok) throw new Error(data.error || 'Error consultando los vuelos');
        if (!uRes.ok) throw new Error(uData.error || 'Error consultando aeronaves');
        // Aunque no haya vuelos en el periodo, el formato se descarga igual (resumen de la aeronave y totales en cero).
        await generateAircraftLogbookPdf({ units: uData.units, flights: data.flights, extra: data, org: uData.org }, { orgName, logoUrl, periodLabel, format: fmt });
      } else if (def.key === 'mantenimiento') {
        const qs = new URLSearchParams({ organizationId, from, to, ...(aircraftId && { aircraftId }) });
        const res = await fetch(`/api/reportes/mantenimiento?${qs}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error consultando mantenimiento');
        await generateMaintenanceBookPdf(data, { orgName, logoUrl, format: fmt });
      } else if (def.key === 'baterias') {
        const res = await fetch(`/api/reportes/baterias?${new URLSearchParams({ organizationId, ...(batteryId && { batteryId }) })}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error consultando baterías');
        await generateBatteryReportPdf(data, { orgName, logoUrl, format: fmt });
      } else if (def.key === 'expediente_tripulante') {
        // Un expediente por tripulante; se pide uno por uno porque cada uno trae su foto (tope de 4,5 MB por respuesta).
        const targets = crewId ? [{ id: crewId }] : crewList;
        const members = [];
        let org = null;
        for (const t of targets) {
          const res = await fetch(`/api/reportes/tripulacion?${new URLSearchParams({ organizationId, personId: t.id })}`);
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Error consultando el expediente');
          members.push(...(data.members || []));
          org = data.org || org;
        }
        if (!members.length) throw new Error('No hay tripulantes para generar el expediente.');
        await generateCrewMemberFilePdf(members, { orgName, org: org || orgNit, logoUrl, format: fmt });
      } else if (def.key === 'tripulacion') {
        const res = await fetch(`/api/reportes/tripulacion?organizationId=${organizationId}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error consultando la tripulación');
        await generateCrewReportPdf(data.members, { orgName, org: data.org || orgNit, logoUrl, format: fmt });
      } else if (def.key === 'capacitacion') {
        const res = await fetch(`/api/capacitacion/compliance?organizationId=${organizationId}&type=${trainingType}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error consultando capacitación');
        await generateTrainingReportPdf(data, { orgName, org: orgNit, logoUrl, format: fmt, typeLabel: TRAINING_TYPE_LABELS[trainingType] });
      } else if (def.key === 'proveedores_lista') {
        const res = await fetch(`/api/reportes/proveedores-inscritos?${new URLSearchParams({ organizationId, ...(supplierId && { supplierId }) })}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error consultando los proveedores');
        await generateSupplierListPdf(data, { orgName, logoUrl, format: fmt });
      } else if (def.key === 'proveedores_auditoria') {
        const res = await fetch(`/api/reportes/proveedores-auditoria?${new URLSearchParams({ organizationId, ...(supplierId && { supplierId }) })}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error consultando el formato de auditoría');
        await generateSupplierAuditFormPdf(data, { orgName, logoUrl, format: fmt });
      } else if (def.key === 'duty') {
        const qs = new URLSearchParams({ organizationId, from, to });
        const res = await fetch(`/api/reportes/duty?${qs}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error consultando tiempos de servicio');
        await generateDutyReportPdf(data.periods, { orgName, org: orgNit, logoUrl, format: fmt, periodLabel });
      } else if (def.key === 'cronograma_anual') {
        const res = await fetch(`/api/reportes/cronograma-anual?${new URLSearchParams({ organizationId, year: String(year) })}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error consultando el cronograma');
        await generateAnnualSchedulePdf({ year: data.year, activities: data.activities }, { orgName, logoUrl, format: fmt, org: data.org || orgNit });
      } else if (def.key === 'vor' || def.key === 'mor') {
        // La definición del formulario (campos visibles, obligatorios y preguntas propias) es la de la organización.
        let fields = effectiveFormFields(def.key, []);
        try {
          const res = await fetch(`/api/sms/report-forms?organizationId=${organizationId}&type=${def.key}`);
          const data = await res.json();
          if (res.ok && Array.isArray(data.fields)) fields = data.fields;
        } catch { /* sin conexión a la definición: se usa la estándar */ }
        await generateOccurrenceReportPdf({ type: def.key, fields, events: UAS_EVENT_OPTIONS, severities: REPORT_SEVERITY_LEVELS.map((x) => ({ code: x, label: { incidente: 'Incidente', incidente_grave: 'Incidente grave', accidente: 'Accidente' }[x] })), org: orgNit }, { orgName, logoUrl, format: fmt });
      } else if (def.key === 'emergencias') {
        const res = await fetch(`/api/organizacion/emergency-contacts?organizationId=${organizationId}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error consultando los números de emergencia');
        await generateEmergencyDirectoryPdf({ contacts: data.contacts, org: orgNit }, { orgName, logoUrl, format: fmt });
      } else if (def.key === 'prevuelo') {
        const res = await fetch(`/api/reportes/prevuelo?${new URLSearchParams({ organizationId, ...(checklistId && { checklistId }) })}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error consultando las listas de chequeo');
        await generatePreflightChecklistPdf(data, { orgName, logoUrl, format: fmt });
      } else if (def.key === 'acuse_manuales') {
        const res = await fetch(`/api/reportes/acuse-manuales?${new URLSearchParams({ organizationId, ...(memberId && { personId: memberId }) })}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error consultando los manuales');
        await generateManualAckPdf(data, { orgName, logoUrl, format: fmt });
      } else if (def.key === 'eta') {
        const res = await fetch(`/api/reportes/eta?organizationId=${organizationId}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error consultando ETA');
        await generateEtaReportPdf(data.items, { orgName, org: orgNit, logoUrl, format: fmt });
      }
    } catch (e) {
      setReportError(e.message);
    } finally {
      setBusy(false);
    }
  }

  // Formato EN BLANCO para diligenciar a mano (urgencias/contingencia): mismo
  // formato de marca pero sin consultar datos — todo vacío/en cero.
  async function handleBlank(def) {
    setBusy(true);
    setReportError(null);
    try {
      const orgName = currentOrg?.name;
      const logoUrl = currentOrg?.logoUrl;
      const fmt = { code: fmtDraft.code, version: fmtDraft.version };
      const base = { orgName, logoUrl, format: fmt, periodLabel: '', org: { nit: currentOrg?.nit || null } };
      switch (def.key) {
        case 'bitacora_piloto': await generatePilotSummaryPdf([], base); break;
        case 'vuelos': await generateAircraftLogbookPdf({ units: [], flights: [], extra: {}, org: null }, base); break;
        case 'mantenimiento': await generateMaintenanceBookPdf({ aircraft: [], events: [], unexpected: [] }, base); break;
        case 'baterias': await generateBatteryReportPdf({ batteries: [] }, base); break;
        case 'expediente_tripulante': await generateCrewMemberFilePdf([], base); break;
        case 'tripulacion': await generateCrewReportPdf([], base); break;
        case 'capacitacion': await generateTrainingReportPdf({ evaluations: [], roster: [] }, { ...base, typeLabel: TRAINING_TYPE_LABELS[trainingType] }); break;
        case 'proveedores_lista': await generateSupplierListPdf({ suppliers: [] }, base); break;
        case 'proveedores_auditoria': await generateSupplierAuditFormPdf({ suppliers: [], criteria: [] }, base); break;
        case 'duty': await generateDutyReportPdf([], base); break;
        case 'eta': await generateEtaReportPdf([], base); break;
        case 'cronograma_anual': await generateAnnualSchedulePdf({ year, activities: [] }, base); break;
        case 'vor':
        case 'mor': await handleGenerate(def); return;
        case 'emergencias': await generateEmergencyDirectoryPdf({ contacts: [], org: base.org }, base); break;
        case 'prevuelo': await generatePreflightChecklistPdf({ checklists: [], org: null }, base); break;
        case 'acuse_manuales': await generateManualAckPdf({ manuals: [], person: null, org: null }, base); break;
        default: throw new Error('Este formato no admite versión en blanco.');
      }
    } catch (e) {
      setReportError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="text-sm text-navy-400">Cargando…</p>;

  if (!context?.personId) {
    return (
      <div>
        <SectionHero eyebrow="Documentación" title="Formatos" description="Descarga en PDF de los formatos operativos disponibles." />
        <p className="text-sm text-navy-400 mt-4">Esta cuenta no tiene todavía un registro de Persona vinculado.</p>
      </div>
    );
  }

  if (!canSee) {
    return (
      <div>
        <SectionHero eyebrow="Documentación" title="Formatos" description="Descarga en PDF de los formatos operativos disponibles." />
        <p className="text-sm text-navy-400 mt-4">Solo un gestor (Jefe de Pilotos, Gerente SMS, Gerente General) puede generar formatos.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SectionHero eyebrow="Documentación" title="Formatos" description="Descarga en PDF de los formatos operativos disponibles — cada uno se genera al momento, con el logo y nombre de tu organización." metric={{ value: REPORT_DEFS.length, label: 'Formatos' }} />

      {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {REPORT_DEFS.map((def) => (
          <button
            key={def.key}
            type="button"
            onClick={() => {
              setSelectedKey((k) => (k === def.key ? null : def.key));
              setReportError(null);
            }}
            className={`flex items-start gap-3 text-left rounded-2xl border p-4 bg-gradient-to-br ${def.wash} transition-all duration-200 ${
              selectedKey === def.key ? 'border-primary ring-1 ring-primary/30' : 'border-navy-100 hover:-translate-y-0.5 hover:shadow-md'
            }`}
          >
            <span className={`flex items-center justify-center w-11 h-11 rounded-xl shrink-0 shadow-sm ${def.tile}`}>
              <span className="material-symbols-outlined text-xl">{def.icon}</span>
            </span>
            <div>
              <p className="text-sm font-bold text-navy">{def.title}</p>
              <p className="text-xs text-navy-400 mt-0.5">{def.description}</p>
            </div>
          </button>
        ))}
      </div>

      {REPORT_DEFS.map((def) => {
        if (selectedKey !== def.key) return null;
        return (
          <div key={def.key} className="bg-white rounded-2xl border border-navy-100 p-4">
            <p className="text-sm font-semibold text-navy mb-3">Generar — {def.title}</p>

            <div className="flex flex-wrap items-end gap-3 mb-4 [&>div]:w-full sm:[&>div]:w-auto [&_select]:w-full [&_select]:min-h-[40px] [&_input]:min-h-[40px]">
              {def.needsPeriod && (
                <>
                  <div>
                    <label className="text-xs font-medium text-navy-400 block mb-1">Desde</label>
                    <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="text-sm border border-navy-200 rounded-lg px-2 py-1.5" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-navy-400 block mb-1">Hasta</label>
                    <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="text-sm border border-navy-200 rounded-lg px-2 py-1.5" />
                  </div>
                </>
              )}
              {def.needsBattery && (
                <div>
                  <label className="text-xs font-medium text-navy-400 block mb-1">Batería (vacío = todas las baterías)</label>
                  <select value={batteryId} onChange={(e) => setBatteryId(e.target.value)} className="text-sm border border-navy-200 rounded-lg px-2 py-1.5 min-w-[220px]">
                    <option value="">Todas las baterías</option>
                    {batteryList.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.serial_number}
                        {b.model ? ` — ${b.model}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {def.needsYear && (
                <div>
                  <label className="text-xs font-medium text-navy-400 block mb-1">Año</label>
                  <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="text-sm border border-navy-200 rounded-lg px-2 py-1.5">
                    {[0, 1, 2, -1].map((d) => {
                      const y = new Date().getFullYear() + d;
                      return <option key={y} value={y}>{y}</option>;
                    })}
                  </select>
                </div>
              )}
              {def.needsCrew && (
                <div>
                  <label className="text-xs font-medium text-navy-400 block mb-1">Tripulante (vacío = un expediente por cada tripulante)</label>
                  <select value={crewId} onChange={(e) => setCrewId(e.target.value)} className="text-sm border border-navy-200 rounded-lg px-2 py-1.5 min-w-[240px]">
                    <option value="">Todos los tripulantes</option>
                    {crewList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {def.needsChecklist && (
                <div>
                  <label className="text-xs font-medium text-navy-400 block mb-1">Lista (vacío = todas las listas Prevuelo)</label>
                  <select value={checklistId} onChange={(e) => setChecklistId(e.target.value)} className="text-sm border border-navy-200 rounded-lg px-2 py-1.5 min-w-[240px]">
                    <option value="">Todas las listas Prevuelo</option>
                    {checklistList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {checklistList.length === 0 && <p className="text-[11px] text-navy-400 mt-1">Aún no tienes listas Prevuelo: saldrá una hoja con renglones en blanco. Créalas en Listas de Chequeo.</p>}
                </div>
              )}
              {def.needsMember && (
                <div>
                  <label className="text-xs font-medium text-navy-400 block mb-1">Persona (vacío = formato sin nombre, para diligenciar a mano)</label>
                  <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className="text-sm border border-navy-200 rounded-lg px-2 py-1.5 min-w-[240px]">
                    <option value="">Sin nombre</option>
                    {memberList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName} — {p.roleLabel}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {def.needsPilot && (
                <div>
                  <label className="text-xs font-medium text-navy-400 block mb-1">Piloto (vacío = todos los pilotos)</label>
                  <select value={pilotId} onChange={(e) => setPilotId(e.target.value)} className="text-sm border border-navy-200 rounded-lg px-2 py-1.5 min-w-[220px]">
                    <option value="">Todos los pilotos</option>
                    {pilotList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {def.needsAircraft && (
                <div>
                  <label className="text-xs font-medium text-navy-400 block mb-1">Aeronave (opcional — vacío = toda la flota)</label>
                  <select value={aircraftId} onChange={(e) => setAircraftId(e.target.value)} className="text-sm border border-navy-200 rounded-lg px-2 py-1.5 min-w-[220px]">
                    <option value="">Todas las aeronaves</option>
                    {aircraftList.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.serial_number} — {a.model_label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {def.needsSupplier && (
                <div>
                  <label className="text-xs font-medium text-navy-400 block mb-1">Proveedor (opcional — vacío = todos)</label>
                  <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="text-sm border border-navy-200 rounded-lg px-2 py-1.5 min-w-[220px]">
                    <option value="">Todos los proveedores</option>
                    {supplierList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {def.needsTrainingType && (
                <div>
                  <label className="text-xs font-medium text-navy-400 block mb-1">Pista</label>
                  <select value={trainingType} onChange={(e) => setTrainingType(e.target.value)} className="text-sm border border-navy-200 rounded-lg px-2 py-1.5 min-w-[180px]">
                    {TRAINING_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {TRAINING_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>


            <div className="flex flex-wrap items-end gap-3 mb-4 border-t border-navy-100 pt-3 [&_input]:min-h-[40px]">
              <div>
                <label className="text-xs font-medium text-navy-400 block mb-1">Código de formato</label>
                <input
                  value={fmtDraft.code}
                  maxLength={24}
                  onChange={(e) => setFmtDraft((d) => ({ ...d, code: e.target.value }))}
                  placeholder="Ej. F-OPS-002"
                  className="text-sm border border-navy-200 rounded-lg px-2 py-1.5 w-40"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-navy-400 block mb-1">Versión</label>
                <input
                  value={fmtDraft.version}
                  maxLength={12}
                  onChange={(e) => setFmtDraft((d) => ({ ...d, version: e.target.value }))}
                  className="text-sm border border-navy-200 rounded-lg px-2 py-1.5 w-24"
                />
              </div>
              <Button variant="ghost" onClick={() => saveFormat(def.key)} disabled={fmtSaving}>
                {fmtSaving ? 'Guardando…' : 'Guardar como predeterminado'}
              </Button>
              <p className="text-[11px] text-navy-300 basis-full">
                Usa el código de tu manual de operaciones: la RAC 100 no define códigos oficiales. Aparece en el encabezado del PDF.
              </p>
              {fmtMsg && <p className={`text-xs basis-full ${fmtMsg.ok ? 'text-emerald-600' : 'text-red-600'}`}>{fmtMsg.text}</p>}
            </div>

            {reportError && <p className="text-sm text-red-600 mb-3">{reportError}</p>}

            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => handleGenerate(def)} disabled={busy}>
                <span className="material-symbols-outlined text-base align-middle mr-1">{busy ? 'hourglass_empty' : 'download'}</span>
                {busy ? 'Generando…' : def.blankOnly ? 'Descargar formato en blanco' : 'Descargar PDF'}
              </Button>
              {!def.blankOnly && <Button variant="ghost" onClick={() => handleBlank(def)} disabled={busy} title="Formato en blanco con el encabezado, para diligenciar a mano en caso de urgencia">
                <span className="material-symbols-outlined text-base align-middle mr-1">draft</span>
                Descargar en blanco
              </Button>}
            </div>
            {!def.blankOnly && <p className="text-[11px] text-navy-300 mt-2">«En blanco» genera el formato sin datos (todo vacío/en cero) para llenarlo a mano en contingencia.</p>}
          </div>
        );
      })}
    </div>
  );
}
