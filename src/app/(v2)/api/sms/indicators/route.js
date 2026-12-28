// Skylog V2.0 — F3/SPI. Catálogo de indicadores (regla C5): los 11 oficiales
// (endpoint /seed-official, precargados con su taxonomía, no editables) + los
// propios (validados contra §5 — qué NO es un SPI — antes de guardarse).
import { createClientSSR } from '@/lib/supabaseServer';
import { resolveCurrentPerson } from '@/lib/v2/duty';
import { validateIndicatorDefinition, OFFICIAL_INDICATORS } from '@skylog/domain';
import { membershipsCanEdit } from '@/lib/v2/permissions';
import { getAuthUser } from '@/lib/v2/authUser';
import { dbError } from '@/lib/v2/apiErrors';

export async function POST(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const { organizationId, name, expectedImprovementPct, measurementType, denominatorUnit, targetType, targetValue, targetDirection, hazardId } = body;
  if (!organizationId || !name) return Response.json({ error: 'organizationId y name son requeridos' }, { status: 400 });

  const { error: resolveError, personId, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!personId) return Response.json({ error: 'Esta cuenta no tiene un registro de Persona vinculado todavía' }, { status: 404 });
  if (!membershipsCanEdit(memberships, organizationId, 'R2')) {
    return Response.json({ error: 'Solo un gestor puede definir indicadores' }, { status: 403 });
  }

  const validation = validateIndicatorDefinition(name);
  if (!validation.valid) return Response.json({ error: validation.reason }, { status: 400 });

  const fields = normalizeMeasurement({ measurementType, denominatorUnit, targetType, targetValue, targetDirection, expectedImprovementPct });
  if (fields.error) return Response.json({ error: fields.error }, { status: 400 });

  // Peligro que mide el KPI (opcional). Si viene, debe ser de la misma organización.
  let hazardIdValue = null;
  if (hazardId) {
    const { data: hz } = await supabase.from('hazards').select('id').eq('id', hazardId).eq('organization_id', organizationId).maybeSingle();
    if (!hz) return Response.json({ error: 'El peligro indicado no existe en esta organización' }, { status: 400 });
    hazardIdValue = hazardId;
  }

  // Un KPI (indicador propio) se vincula a los OBJETIVOS (sección Objetivos), no a peligros.
  // (Los SPI oficiales se siembran por /seed-official y no pasan por aquí.)
  const { data, error } = await supabase
    .from('safety_indicators')
    .insert({
      organization_id: organizationId,
      name,
      is_official: false,
      created_by: personId,
      hazard_id: hazardIdValue,
      ...fields.values,
    })
    .select()
    .single();
  if (error) return dbError(error, 'sms/indicators');
  return Response.json({ indicator: data });
}

// Valida y normaliza los campos de medición/meta de un KPI propio.
// measurement_type ∈ rate_cycles|rate_other|count|percentage.
// Las tasas pueden tener meta por mejora (improvement) o fija; conteo/porcentaje
// solo meta fija. Una meta fija exige un valor y una dirección.
const MEASUREMENT_TYPES = ['rate_cycles', 'rate_other', 'count', 'percentage'];
const DENOMINATOR_UNITS = ['ciclos_vuelo', 'horas_vuelo', 'horas_hombre', 'operaciones'];
function normalizeMeasurement({ measurementType, denominatorUnit, targetType, targetValue, targetDirection, expectedImprovementPct }) {
  const mt = measurementType || 'rate_cycles';
  if (!MEASUREMENT_TYPES.includes(mt)) return { error: 'Tipo de medición no válido' };
  const isRate = mt === 'rate_cycles' || mt === 'rate_other';
  const tt = targetType || (isRate ? 'improvement' : 'fixed');
  if (!['improvement', 'fixed'].includes(tt)) return { error: 'Tipo de meta no válido' };
  if (!isRate && tt === 'improvement') return { error: 'Un indicador de conteo o porcentaje necesita una meta fija, no por mejora' };

  const values = {
    measurement_type: mt,
    denominator_unit: mt === 'rate_other' ? (DENOMINATOR_UNITS.includes(denominatorUnit) ? denominatorUnit : 'horas_vuelo') : null,
    target_type: tt,
    expected_improvement_pct: null,
    target_value: null,
    target_direction: targetDirection === 'higher_better' ? 'higher_better' : 'lower_better',
  };

  if (tt === 'improvement') {
    values.expected_improvement_pct = expectedImprovementPct == null || expectedImprovementPct === '' ? null : Number(expectedImprovementPct);
    if (values.expected_improvement_pct != null && !Number.isFinite(values.expected_improvement_pct)) {
      return { error: 'La mejora esperada debe ser un número' };
    }
  } else {
    if (targetValue == null || targetValue === '' || !Number.isFinite(Number(targetValue))) {
      return { error: 'La meta fija debe ser un número' };
    }
    values.target_value = Number(targetValue);
  }
  return { values };
}

export async function PATCH(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const { indicatorId, organizationId } = body;
  if (!indicatorId || !organizationId) return Response.json({ error: 'indicatorId y organizationId son requeridos' }, { status: 400 });

  const { error: resolveError, personId, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!personId) return Response.json({ error: 'Esta cuenta no tiene un registro de Persona vinculado todavía' }, { status: 404 });
  if (!membershipsCanEdit(memberships, organizationId, 'R2')) {
    return Response.json({ error: 'Solo un gestor puede editar indicadores' }, { status: 403 });
  }

  // Cargar el indicador para conocer su alcance (oficial vs propio) y confirmar la organización.
  const { data: current, error: loadError } = await supabase
    .from('safety_indicators')
    .select('id, organization_id, is_official')
    .eq('id', indicatorId)
    .eq('organization_id', organizationId)
    .single();
  if (loadError || !current) return Response.json({ error: 'Indicador no encontrado' }, { status: 404 });

  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);
  const updates = {};

  if (has('name')) {
    // La taxonomía oficial (MAUT-1.0-22-005) es inmutable: su nombre no se cambia.
    if (current.is_official) return Response.json({ error: 'El nombre de un indicador oficial no se puede cambiar' }, { status: 400 });
    const name = String(body.name || '').trim();
    const validation = validateIndicatorDefinition(name);
    if (!validation.valid) return Response.json({ error: validation.reason }, { status: 400 });
    updates.name = name;
  }

  // Edición del tipo de medición / meta. En un SPI oficial la medición queda
  // bloqueada en tasa por mil ciclos (taxonomía MAUT), pero la meta sí se edita.
  const touchesMeasurement = ['measurementType', 'denominatorUnit', 'targetType', 'targetValue', 'targetDirection'].some(has);
  if (touchesMeasurement) {
    const fields = normalizeMeasurement({
      measurementType: current.is_official ? 'rate_cycles' : body.measurementType,
      denominatorUnit: current.is_official ? null : body.denominatorUnit,
      targetType: body.targetType,
      targetValue: body.targetValue,
      targetDirection: body.targetDirection,
      expectedImprovementPct: has('expectedImprovementPct') ? body.expectedImprovementPct : undefined,
    });
    if (fields.error) return Response.json({ error: fields.error }, { status: 400 });
    Object.assign(updates, fields.values);
  } else if (has('expectedImprovementPct')) {
    const raw = body.expectedImprovementPct;
    if (raw === null || raw === '') {
      updates.expected_improvement_pct = null;
    } else {
      const num = Number(raw);
      if (!Number.isFinite(num)) return Response.json({ error: 'La mejora esperada debe ser un número' }, { status: 400 });
      updates.expected_improvement_pct = num;
    }
  }

  if (has('active')) updates.active = !!body.active;

  // Peligro que mide el KPI (solo propios; opcional, '' o null lo desvincula).
  if (has('hazardId') && !current.is_official) {
    if (!body.hazardId) {
      updates.hazard_id = null;
    } else {
      const { data: hz } = await supabase.from('hazards').select('id').eq('id', body.hazardId).eq('organization_id', organizationId).maybeSingle();
      if (!hz) return Response.json({ error: 'El peligro indicado no existe en esta organización' }, { status: 400 });
      updates.hazard_id = body.hazardId;
    }
  }

  if (Object.keys(updates).length === 0) return Response.json({ error: 'No hay cambios para guardar' }, { status: 400 });

  const { data, error } = await supabase
    .from('safety_indicators')
    .update(updates)
    .eq('id', indicatorId)
    .eq('organization_id', organizationId)
    .select()
    .single();
  if (error) return dbError(error, 'sms/indicators');
  return Response.json({ indicator: data });
}

export async function DELETE(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const body = await request.json().catch(() => ({}));
  const indicatorId = body.indicatorId || searchParams.get('indicatorId');
  const organizationId = body.organizationId || searchParams.get('organizationId');
  if (!indicatorId || !organizationId) return Response.json({ error: 'indicatorId y organizationId son requeridos' }, { status: 400 });

  const { error: resolveError, personId, memberships } = await resolveCurrentPerson(supabase, user.id);
  if (resolveError) return Response.json({ error: 'No se pudo resolver la persona' }, { status: 500 });
  if (!personId) return Response.json({ error: 'Esta cuenta no tiene un registro de Persona vinculado todavía' }, { status: 404 });
  if (!membershipsCanEdit(memberships, organizationId, 'R2')) {
    return Response.json({ error: 'Solo un gestor puede eliminar indicadores' }, { status: 403 });
  }

  // Cargar el indicador para confirmar la organización y su alcance.
  const { data: current, error: loadError } = await supabase
    .from('safety_indicators')
    .select('id, organization_id, is_official')
    .eq('id', indicatorId)
    .eq('organization_id', organizationId)
    .single();
  if (loadError || !current) return Response.json({ error: 'Indicador no encontrado' }, { status: 404 });

  // Los SPI oficiales (taxonomía MAUT-1.0-22-005) son del catálogo; no se eliminan.
  if (current.is_official) {
    return Response.json({ error: 'Un indicador oficial (SPI) no se puede eliminar; es parte del catálogo de la Aerocivil' }, { status: 400 });
  }

  // Borra el KPI y, en cascada, sus avances mensuales, planes de acción y
  // vínculos con objetivos (FK on delete cascade).
  const { error } = await supabase
    .from('safety_indicators')
    .delete()
    .eq('id', indicatorId)
    .eq('organization_id', organizationId)
    .eq('is_official', false);
  if (error) return dbError(error, 'sms/indicators');
  return Response.json({ ok: true });
}

export async function GET(request) {
  const supabase = await createClientSSR();
  const user = await getAuthUser(supabase);
  if (!user) return Response.json({ error: 'No autenticado' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get('organizationId');
  if (!organizationId) return Response.json({ error: 'organizationId es requerido' }, { status: 400 });

  const { data, error } = await supabase
    .from('safety_indicators')
    .select('*')
    .eq('organization_id', organizationId)
    .order('is_official', { ascending: false })
    .order('created_at');
  if (error) return dbError(error, 'sms/indicators');
  return Response.json({ indicators: data, officialCatalog: OFFICIAL_INDICATORS });
}
