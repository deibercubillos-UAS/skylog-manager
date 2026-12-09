// Skylog V2.0 — F3/SPI. Descarga de los indicadores (SPI + KPI) y sus avances
// mensuales en Excel. Incluye TODO lo cargado: un indicador sin datos o con
// valores en cero igual aparece (en la hoja Indicadores siempre; en Avances con
// las filas que tenga, si tiene). Solo lectura: basta con ser miembro activo.
import ExcelJS from 'exceljs';
import { createClientSSR } from '@/lib/supabaseServer';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { getAuthUser } from '@/lib/v2/authUser';
import { dbError } from '@/lib/v2/apiErrors';

export const dynamic = 'force-dynamic';

const MEASUREMENT_LABELS = {
  rate_cycles: 'Tasa por mil ciclos de vuelo',
  rate_other: 'Tasa por otro denominador',
  count: 'Conteo (número)',
  percentage: 'Porcentaje (%)',
};
const DENOMINATOR_LABELS = {
  ciclos_vuelo: 'Ciclos de vuelo',
  horas_vuelo: 'Horas de vuelo',
  horas_hombre: 'Horas-hombre',
  operaciones: 'Operaciones',
};
const MONTHS = ['', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function targetText(ind) {
  if (ind.target_type === 'fixed') {
    if (ind.target_value == null) return '';
    const dir = ind.target_direction === 'higher_better' ? '≥' : '≤';
    return `${dir} ${ind.target_value}`;
  }
  if (ind.expected_improvement_pct != null) return `Mejora ${Math.round(ind.expected_improvement_pct * 100)}%`;
  return '';
}

export async function GET(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get('organizationId');
  if (!organizationId) return Response.json({ error: 'organizationId es requerido' }, { status: 400 });

  const { error: resolveError, organizationIds } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!organizationIds.includes(organizationId)) return Response.json({ error: 'Sin membresía activa en esa organización' }, { status: 403 });

  const { data: org } = await supabase
    .from('organizations')
    .select('name, nit')
    .eq('id', organizationId)
    .maybeSingle();

  const { data: indicators, error } = await supabase
    .from('safety_indicators')
    .select('*')
    .eq('organization_id', organizationId)
    .order('is_official', { ascending: false })
    .order('created_at');
  if (error) return dbError(error, 'sms/indicators/export');

  const ids = (indicators || []).map((i) => i.id);
  let monthly = [];
  if (ids.length) {
    const { data: m, error: mErr } = await supabase
      .from('safety_indicator_monthly')
      .select('indicator_id, year, month, events, denominator_value, value, rate')
      .in('indicator_id', ids)
      .order('year', { ascending: true })
      .order('month', { ascending: true });
    if (mErr) return dbError(mErr, 'sms/indicators/export');
    monthly = m || [];
  }
  const byIndicator = new Map();
  for (const row of monthly) {
    if (!byIndicator.has(row.indicator_id)) byIndicator.set(row.indicator_id, []);
    byIndicator.get(row.indicator_id).push(row);
  }

  // Modo JSON: alimenta el generador de PDF (formato de marca) del cliente.
  if (searchParams.get('as') === 'json') {
    return Response.json({ org: org || null, indicators: indicators || [], monthly });
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = 'BitaFly';
  wb.created = new Date();
  const stamp = new Date().toISOString().slice(0, 10);
  const fecha = new Date().toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });

  // Encabezado de formato: banda con organización/NIT, título, código/versión y
  // fecha — para que la descarga no salga en plano, sino como un formato.
  function addFormHeader(ws, subtitle, lastCol) {
    const org1 = (org?.name || 'BitaFly UAS').toUpperCase();
    const nit = org?.nit ? `NIT ${org.nit}` : '';
    ws.mergeCells(1, 1, 1, lastCol);
    ws.getCell('A1').value = org1 + (nit ? `  ·  ${nit}` : '');
    ws.getCell('A1').font = { bold: true, size: 13, color: { argb: 'FF1A202C' } };
    ws.mergeCells(2, 1, 2, lastCol);
    ws.getCell('A2').value = `Indicadores de seguridad operacional (SPI/KPI) — ${subtitle}`;
    ws.getCell('A2').font = { bold: true, size: 11, color: { argb: 'FFEC5B13' } };
    ws.mergeCells(3, 1, 3, lastCol);
    ws.getCell('A3').value = `Código: SMS-IND · Versión: 1.0 · Fecha de descarga: ${fecha}`;
    ws.getCell('A3').font = { size: 9, color: { argb: 'FF64748B' } };
    ws.addRow([]);
  }

  // Escribe la fila de títulos de la tabla (en negrita, fondo navy) y aplica anchos.
  function tableHeader(ws, widths, titles) {
    widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
    const row = ws.addRow(titles);
    row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    row.eachCell((c) => {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1A202C' } };
    });
  }

  // Hoja 1: Indicadores (una fila por SPI/KPI, aunque no tenga datos)
  const s1 = wb.addWorksheet('Indicadores');
  addFormHeader(s1, 'Catálogo', 7);
  tableHeader(s1, [8, 42, 28, 16, 14, 9, 16], ['Tipo', 'Nombre', 'Cómo se mide', 'Denominador', 'Meta', 'Activo', 'Meses con datos']);
  for (const ind of indicators || []) {
    s1.addRow([
      ind.is_official ? 'SPI' : 'KPI',
      ind.name,
      MEASUREMENT_LABELS[ind.measurement_type] || MEASUREMENT_LABELS.rate_cycles,
      ind.measurement_type === 'rate_other' ? (DENOMINATOR_LABELS[ind.denominator_unit] || '') : '',
      targetText(ind),
      ind.active ? 'Sí' : 'No',
      (byIndicator.get(ind.id) || []).length,
    ]);
  }

  // Hoja 2: Avances mensuales (una fila por dato cargado; incluye ceros)
  const s2 = wb.addWorksheet('Avances mensuales');
  addFormHeader(s2, 'Avances mensuales', 7);
  tableHeader(s2, [8, 42, 8, 8, 20, 16, 14], ['Tipo', 'Indicador', 'Año', 'Mes', 'Numerador / Eventos', 'Denominador', 'Valor']);
  for (const ind of indicators || []) {
    for (const r of byIndicator.get(ind.id) || []) {
      s2.addRow([
        ind.is_official ? 'SPI' : 'KPI',
        ind.name,
        r.year,
        MONTHS[r.month] || r.month,
        r.events ?? '',
        r.denominator_value ?? '',
        r.value ?? r.rate ?? '',
      ]);
    }
  }

  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  return new Response(buffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="indicadores-sms-bitafly-${stamp}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
}
