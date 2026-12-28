-- Skylog V2.0 — SMS · Reintroduce el enlace KPI → peligro (Fase 4 de "Gestión
-- del riesgo"). La columna existió (20261127130000) y se soltó
-- (20261127160000) cuando los KPIs se ligaron solo a objetivos. Con la pantalla
-- unificada volvemos a permitir que un KPI declare, de forma OPCIONAL, el
-- peligro que mide, para mostrarlo en la tarjeta del peligro.
--
-- Diferencia con la versión anterior: antes era NOT NULL por API y la FK era
-- ON DELETE RESTRICT (borrar un peligro se bloqueaba si tenía KPIs). Ahora es
-- OPCIONAL y ON DELETE SET NULL: borrar un peligro desvincula sus KPIs sin
-- borrarlos ni bloquear la eliminación.
alter table public.safety_indicators
  add column if not exists hazard_id uuid references public.hazards(id) on delete set null;

create index if not exists safety_indicators_hazard_idx on public.safety_indicators (hazard_id);

comment on column public.safety_indicators.hazard_id is
  'KPI propio (is_official=false): peligro que mide, OPCIONAL. Los SPI oficiales no llevan peligro. ON DELETE SET NULL: borrar el peligro desvincula el KPI.';
