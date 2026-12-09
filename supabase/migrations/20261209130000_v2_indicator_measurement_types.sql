-- Skylog V2.0 — SMS / Indicadores. Tipos de medición y metas flexibles.
--
-- Hasta ahora TODO indicador (SPI oficial y KPI propio) se medía con la única
-- fórmula de la circular MAUT: eventos ÷ ciclos de vuelo × 1000 (tasa por mil),
-- y la meta solo se derivaba de un % de mejora. Eso es correcto para los SPI
-- oficiales, pero un KPI propio puede ser un conteo absoluto (ej. capacitaciones
-- dictadas) o un porcentaje (ej. % de asistencia), con meta en número o en %.
--
-- Esta migración añade a cada indicador un `measurement_type` y una meta
-- configurable. Los SPI oficiales quedan intactos: measurement_type='rate_cycles'
-- y target_type='improvement' (el flujo de líneas de alerta no cambia).

-- ── safety_indicators: tipo de medición + meta ────────────────────────────
alter table public.safety_indicators
  add column if not exists measurement_type text not null default 'rate_cycles'
    check (measurement_type in ('rate_cycles', 'rate_other', 'count', 'percentage')),
  add column if not exists denominator_unit text
    check (denominator_unit in ('ciclos_vuelo', 'horas_vuelo', 'horas_hombre', 'operaciones')),
  add column if not exists target_type text
    check (target_type in ('improvement', 'fixed')),
  add column if not exists target_value numeric,
  add column if not exists target_direction text not null default 'lower_better'
    check (target_direction in ('higher_better', 'lower_better'));

comment on column public.safety_indicators.measurement_type is
  'Cómo se mide: rate_cycles (eventos÷ciclos×1000, el único de los SPI oficiales), rate_other (tasa sobre otro denominador: horas de vuelo, horas-hombre, operaciones), count (conteo absoluto, ej. capacitaciones dictadas), percentage (eventos÷denominador×100, ej. % de asistencia).';
comment on column public.safety_indicators.denominator_unit is
  'Solo para measurement_type=rate_other: la unidad del denominador mensual que captura el gestor.';
comment on column public.safety_indicators.target_type is
  'improvement = meta derivada (% de mejora sobre la línea base + líneas de alerta, metodología MAUT para tasas); fixed = meta fija escrita a mano (target_value) con dirección (target_direction).';
comment on column public.safety_indicators.target_value is
  'Meta fija cuando target_type=fixed: un número (count/rate) o un porcentaje 0–100 (percentage).';
comment on column public.safety_indicators.target_direction is
  'higher_better: cumple si el valor ≥ meta (ej. % asistencia). lower_better: cumple si el valor ≤ meta (ej. tasa de eventos). Por defecto lower_better.';

-- Backfill: lo existente eran todas tasas por ciclos con meta por mejora.
update public.safety_indicators
   set target_type = case when expected_improvement_pct is not null then 'improvement' else null end
 where target_type is null;

-- ── safety_indicator_monthly: valor canónico + denominador propio del mes ──
alter table public.safety_indicator_monthly
  add column if not exists value numeric,
  add column if not exists denominator_value numeric;

comment on column public.safety_indicator_monthly.value is
  'Valor medido del mes, ya en la unidad del indicador: la tasa (rate_cycles/rate_other), el conteo (count) o el porcentaje (percentage). Snapshot calculado server-side — las líneas de alerta y el cumplimiento de meta se evalúan sobre esta columna.';
comment on column public.safety_indicator_monthly.denominator_value is
  'Denominador usado ese mes para rate_other (horas de vuelo, etc.) o percentage (base del porcentaje). NULL para rate_cycles (usa organization_monthly_cycles) y count.';

-- Backfill: el valor canónico de lo ya capturado era la tasa por ciclos.
update public.safety_indicator_monthly
   set value = rate
 where value is null;
