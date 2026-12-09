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

  const wb = new ExcelJS.Workbook();
  wb.creator = 'BitaFly';
  wb.created = new Date();

  // Hoja 1: Indicadores (una fila por SPI/KPI, aunque no tenga datos)
  const s1 = wb.addWorksheet('Indicadores');
  s1.columns = [
    { header: 'Tipo', key: 'tipo', width: 8 },
    { header: 'Nombre', key: 'nombre', width: 42 },
    { header: 'Cómo se mide', key: 'medicion', width: 28 },
    { header: 'Denominador', key: 'denominador', width: 16 },
    { header: 'Meta', key: 'meta', width: 14 },
    { header: 'Activo', key: 'activo', width: 9 },
    { header: 'Meses con datos', key: 'meses', width: 16 },
  ];
  for (const ind of indicators || []) {
    s1.addRow({
      tipo: ind.is_official ? 'SPI' : 'KPI',
      nombre: ind.name,
      medicion: MEASUREMENT_LABELS[ind.measurement_type] || MEASUREMENT_LABELS.rate_cycles,
      denominador: ind.measurement_type === 'rate_other' ? (DENOMINATOR_LABELS[ind.denominator_unit] || '') : '',
      meta: targetText(ind),
      activo: ind.active ? 'Sí' : 'No',
      meses: (byIndicator.get(ind.id) || []).length,
    });
  }
  s1.getRow(1).font = { bold: true };

  // Hoja 2: Avances mensuales (una fila por dato cargado; incluye ceros)
  const s2 = wb.addWorksheet('Avances mensuales');
  s2.columns = [
    { header: 'Tipo', key: 'tipo', width: 8 },
    { header: 'Indicador', key: 'nombre', width: 42 },
    { header: 'Año', key: 'anio', width: 8 },
    { header: 'Mes', key: 'mes', width: 8 },
    { header: 'Numerador / Eventos', key: 'eventos', width: 20 },
    { header: 'Denominador', key: 'denominador', width: 16 },
    { header: 'Valor', key: 'valor', width: 14 },
  ];
  for (const ind of indicators || []) {
    const rows = byIndicator.get(ind.id) || [];
    for (const r of rows) {
      s2.addRow({
        tipo: ind.is_official ? 'SPI' : 'KPI',
        nombre: ind.name,
        anio: r.year,
        mes: MONTHS[r.month] || r.month,
        eventos: r.events ?? '',
        denominador: r.denominator_value ?? '',
        valor: r.value ?? r.rate ?? '',
      });
    }
  }
  s2.getRow(1).font = { bold: true };

  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(buffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="indicadores-sms-bitafly-${stamp}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
}
