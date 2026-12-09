// Skylog V2.0 — F3/SPI. Descarga de los indicadores (SPI + KPI) y sus avances
// mensuales en Excel. Incluye TODO lo cargado: un indicador sin datos o con
// valores en cero igual aparece (en la hoja Indicadores siempre; en Avances con
// las filas que tenga, si tiene). Solo lectura: basta con ser miembro activo.
import ExcelJS from 'exceljs';
import { createClientSSR } from '@/lib/supabaseServer';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { getAuthUser } from '@/lib/v2/authUser';
import { dbError } from '@/lib/v2/apiErrors';
import { excelLogoFor } from '@/lib/v2/excelLogo';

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
    .select('name, nit, logo_url')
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

  // Logo (organización o BitaFly) incrustado en cada hoja.
  const logo = await excelLogoFor(org?.logo_url);
  const logoId = logo ? wb.addImage(logo) : null;

  // Encabezado de formato: banda con organización/NIT, título, código/versión y
  // fecha — para que la descarga no salga en plano, sino como un formato.
  function addFormHeader(ws, subtitle, lastCol) {
    const org1 = (org?.name || 'BitaFly UAS').toUpperCase();
    const nit = org?.nit ? `NIT ${org.nit}` : '';
    // Con logo, el texto arranca en la columna C (A:B quedan para la imagen).
    const textCol = logoId != null ? 3 : 1;
    const letter = logoId != null ? 'C' : 'A';
    ws.getRow(1).height = 20;
    ws.getRow(2).height = 16;
    ws.getRow(3).height = 14;
    ws.mergeCells(1, textCol, 1, lastCol);
    ws.getCell(`${letter}1`).value = org1 + (nit ? `  ·  ${nit}` : '');
    ws.getCell(`${letter}1`).font = { bold: true, size: 13, color: { argb: 'FF1A202C' } };
    ws.getCell(`${letter}1`).alignment = { vertical: 'middle' };
    ws.mergeCells(2, textCol, 2, lastCol);
    ws.getCell(`${letter}2`).value = `Indicadores de seguridad operacional (SPI/KPI) — ${subtitle}`;
    ws.getCell(`${letter}2`).font = { bold: true, size: 11, color: { argb: 'FFEC5B13' } };
    ws.mergeCells(3, textCol, 3, lastCol);
    ws.getCell(`${letter}3`).value = `Código: SMS-IND · Versión: 1.0 · Fecha de descarga: ${fecha}`;
    ws.getCell(`${letter}3`).font = { size: 9, color: { argb: 'FF64748B' } };
    if (logoId != null) {
      // Imagen flotante sobre A1:B3 (no depende del ancho de columna).
      ws.addImage(logoId, { tl: { col: 0.15, row: 0.15 }, ext: { width: 110, height: 52 } });
    }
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
