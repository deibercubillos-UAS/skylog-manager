// Skylog V2.0 — F3/SPI. Dato mensual de un indicador (eventos). La tasa
// (eventos/ciclos×1000) se calcula server-side con monthlyRate() del dominio,
// nunca se acepta como valor del cliente (regla S2) — depende de los ciclos
// ya capturados en organization_monthly_cycles para ese mismo periodo.
import { createClientSSR } from '@/lib/supabaseServer';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { monthlyValue } from '@skylog/domain';
import { membershipsCanEdit } from '@/lib/v2/permissions';
import { getAuthUser } from '@/lib/v2/authUser';
import { dbError } from '@/lib/v2/apiErrors';

export async function POST(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const { indicatorId, year, month, events, denominator } = body;
  if (!indicatorId || !year || !month || events == null) {
    return Response.json({ error: 'indicatorId, year, month y events son requeridos' }, { status: 400 });
  }

  const { error: resolveError, personId, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!personId) return Response.json({ error: 'Esta cuenta no tiene un registro de Persona vinculado todavía' }, { status: 404 });

  const { data: indicator, error: indicatorError } = await supabase
    .from('safety_indicators')
    .select('id, organization_id, measurement_type')
    .eq('id', indicatorId)
    .maybeSingle();
  if (indicatorError) return Response.json({ error: 'Error verificando el indicador' }, { status: 500 });
  if (!indicator) return Response.json({ error: 'Indicador no encontrado' }, { status: 404 });
  if (!membershipsCanEdit(memberships, indicator.organization_id, 'R3')) {
    return Response.json({ error: 'Solo un gestor puede capturar datos mensuales' }, { status: 403 });
  }

  const measurementType = indicator.measurement_type || 'rate_cycles';

  // rate_cycles usa el denominador compartido (ciclos del mes); los demás, el
  // denominador propio que envía el gestor (rate_other/percentage) o ninguno (count).
  let denominatorValue = null;
  if (measurementType === 'rate_cycles') {
    const { data: cyclesRow } = await supabase
      .from('organization_monthly_cycles')
      .select('cycles')
      .eq('organization_id', indicator.organization_id)
      .eq('year', year)
      .eq('month', month)
      .maybeSingle();
    denominatorValue = cyclesRow?.cycles || 0;
  } else if (measurementType === 'rate_other' || measurementType === 'percentage') {
    if (denominator == null || Number(denominator) <= 0) {
      return Response.json({ error: 'Este indicador requiere el denominador del mes (mayor que cero)' }, { status: 400 });
    }
    denominatorValue = Number(denominator);
  }

  const value = monthlyValue({ measurementType, events: Number(events), denominator: denominatorValue, cycles: denominatorValue });

  const { data, error } = await supabase
    .from('safety_indicator_monthly')
    .upsert(
      {
        indicator_id: indicatorId,
        organization_id: indicator.organization_id,
        year,
        month,
        events: Number(events),
        denominator_value: denominatorValue,
        value,
        rate: value, // back-compat: para rate_cycles sigue siendo la tasa
        created_by: personId,
      },
      { onConflict: 'indicator_id,year,month' }
    )
    .select()
    .single();
  if (error) return dbError(error, 'sms/indicators/monthly');
  return Response.json({ monthly: data, denominatorUsed: denominatorValue });
}

export async function GET(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const indicatorId = searchParams.get('indicatorId');
  if (!indicatorId) return Response.json({ error: 'indicatorId es requerido' }, { status: 400 });

  const { data, error } = await supabase
    .from('safety_indicator_monthly')
    .select('*')
    .eq('indicator_id', indicatorId)
    .order('year')
    .order('month');
  if (error) return dbError(error, 'sms/indicators/monthly');
  return Response.json({ monthly: data });
}
