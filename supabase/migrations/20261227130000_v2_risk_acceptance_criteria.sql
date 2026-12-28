-- Skylog V2.0 — SMS · Criterio de aceptación del riesgo (Fase 1 de la
-- unificación "Gestión del riesgo"). Hasta ahora el sistema clasificaba la
-- zona (aceptable/tolerable/inaceptable) pero NO registraba quién acepta o
-- aprueba cada zona ni bajo qué condición. Esta migración agrega:
--
--  1) risk_matrices.approval_rules — regla CONFIGURABLE por organización
--     (regla C3): qué aprobador exige cada zona. Forma:
--       { "aceptable": "auto", "tolerable": "gerente_sms", "inaceptable": "srb" }
--     Valores admitidos por aprobador: 'auto' (sin aprobación),
--     'admin' | 'jefe_pilotos' | 'gerente_sms' (rol), 'srb' | 'sag' (comité).
--
--  2) risk_assessments.* — la DECISIÓN de aceptación tomada sobre la zona
--     residual del peligro (o la inicial si no hay mitigación): quién, con qué
--     rol, cuándo y una nota. Es evidencia histórica, no se recalcula.
--
-- No se crean tablas nuevas: ambas ya tienen RLS y organization_id; estas
-- columnas quedan cubiertas por las políticas existentes.

alter table public.risk_matrices
  add column if not exists approval_rules jsonb not null default '{}'::jsonb;

comment on column public.risk_matrices.approval_rules is
  'Regla configurable (C3): zona → aprobador. { aceptable|tolerable|inaceptable: "auto"|"admin"|"jefe_pilotos"|"gerente_sms"|"srb"|"sag" }. Vacío = sin configurar (el dominio aplica el valor por defecto).';

alter table public.risk_assessments
  add column if not exists acceptance_zone text,
  add column if not exists accepted_by uuid references public.people(id),
  add column if not exists accepted_role text,
  add column if not exists accepted_at timestamptz,
  add column if not exists acceptance_note text;

comment on column public.risk_assessments.acceptance_zone is
  'Zona sobre la que se tomó la decisión de aceptación (normalmente la residual; la inicial si no hay mitigación).';
comment on column public.risk_assessments.accepted_by is
  'Persona que aceptó/aprobó el riesgo. NULL mientras la zona exija aprobación y nadie la haya dado.';
comment on column public.risk_assessments.accepted_role is
  'Rol con el que se aprobó (admin|jefe_pilotos|gerente_sms|srb|sag), para la trazabilidad aunque la persona cambie de rol después.';
