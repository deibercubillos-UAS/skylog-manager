// Skylog V2.0 — F3/SPI. Líneas de alerta, meta y activación de alerta para un
// indicador — calculadas en vivo sobre los datos mensuales ya capturados
// (13-herramientas-spi.md §3.2/§3.3/§9.2). No se persiste el resultado: D5
// dice que las líneas/meta se "congelan al cerrar el año" — ese cierre
// explícito y auditable (con reapertura documentada si se corrige un mes
// anterior) queda como pieza pendiente; por ahora esta ruta es de solo
// lectura/cálculo, siempre sobre el año anterior más reciente disponible.
import { createClientSSR } from '@/lib/supabaseServer';
import { computeAlertLines, computeTarget, evaluateAlertActivation, evaluateFixedTarget } from '@skylog/domain';
import { getAuthUser } from '@/lib/v2/authUser';

export async function GET(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const indicatorId = searchParams.get('indicatorId');
  const year = Number(searchParams.get('year'));
  if (!indicatorId || !year) return Response.json({ error: 'indicatorId y year son requeridos' }, { status: 400 });

  const { data: indicator, error: indicatorError } = await supabase
    .from('safety_indicators')
    .select('id, expected_improvement_pct, measurement_type, target_type, target_value, target_direction')
    .eq('id', indicatorId)
    .maybeSingle();
  if (indicatorError) return Response.json({ error: 'Error verificando el indicador' }, { status: 500 });
  if (!indicator) return Response.json({ error: 'Indicador no encontrado' }, { status: 404 });

  const { data: monthly, error: monthlyError } = await supabase
    .from('safety_indicator_monthly')
    .select('year, month, value, rate')
    .eq('indicator_id', indicatorId)
    .in('year', [year - 1, year])
    .order('month');
  if (monthlyError) return Response.json({ error: monthlyError.message }, { status: 500 });

  // `value` es el valor canónico; para datos antiguos cae a `rate` (back-compat).
  const val = (m) => Number(m.value ?? m.rate);
  const previousYearValues = (monthly || []).filter((m) => m.year === year - 1).map(val);
  const currentYearValues = (monthly || []).filter((m) => m.year === year).map(val);

  // Meta FIJA (conteo, porcentaje, o cualquier indicador con target_type='fixed'):
  // se compara contra la meta escrita, sin líneas de alerta ni año anterior.
  if (indicator.target_type === 'fixed') {
    const direction = indicator.target_direction || 'lower_better';
    const activation = evaluateFixedTarget(currentYearValues, indicator.target_value, direction);
    return Response.json({
      mode: 'fixed',
      alertLines: null,
      target: indicator.target_value != null ? Number(indicator.target_value) : null,
      direction,
      activation,
      previousYearValues,
      currentYearValues,
    });
  }

  // Meta por MEJORA (metodología MAUT de tasas): líneas de alerta sobre el año anterior.
  if (previousYearValues.length === 0) {
    return Response.json({ error: `Sin datos del año anterior (${year - 1}) — las líneas de alerta se calculan sobre ese año` }, { status: 409 });
  }

  const alertLines = computeAlertLines(previousYearValues);
  const target =
    indicator.expected_improvement_pct != null ? computeTarget(previousYearValues, Number(indicator.expected_improvement_pct)) : null;
  const activation = evaluateAlertActivation(currentYearValues, alertLines);

  return Response.json({
    mode: 'rate',
    alertLines,
    target,
    activation,
    previousYearRates: previousYearValues,
    currentYearRates: currentYearValues,
    previousYearValues,
    currentYearValues,
  });
}
