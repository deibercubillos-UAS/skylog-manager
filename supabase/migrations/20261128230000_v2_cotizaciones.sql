-- Skylog V2.0 — Cotizaciones: almacena los clientes cotizados (para reutilizar/
-- autocompletar) y numera las cotizaciones de forma automática y progresiva por
-- organización y año (formato COT-AÑO-CONSECUTIVO, ej. COT-2026-001).
--
-- Regla del proyecto: tabla nueva = RLS + organization_id + política en la misma
-- migración. La página /cotizaciones está oculta del menú (acceso solo por URL);
-- lectura y escritura: cualquier miembro activo de la organización.

-- Clientes cotizados (upsert por documento dentro de la organización).
create table cotizacion_clientes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  documento text,
  nombre text not null,
  contacto text,
  ciudad text,
  telefono text,
  direccion text,
  correo text,
  created_by uuid references people(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table cotizacion_clientes is 'Cotizaciones — clientes a los que se les ha hecho una cotización (reutilizar/autocompletar).';
create index cotizacion_clientes_org_idx on cotizacion_clientes (organization_id);
-- Un cliente por documento dentro de la organización (habilita el upsert); los sin documento pueden repetirse.
create unique index cotizacion_clientes_org_doc_uidx on cotizacion_clientes (organization_id, documento) where documento is not null;

-- Una fila por cotización generada; el consecutivo es único por organización y año.
create table cotizaciones (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  anio int not null,
  consecutivo int not null,
  numero text not null,
  cliente_id uuid references cotizacion_clientes(id) on delete set null,
  cliente_nombre text,
  cliente_documento text,
  total bigint,
  detalle jsonb,
  created_by uuid references people(id),
  created_at timestamptz not null default now()
);
comment on table cotizaciones is 'Cotizaciones — una fila por cotización generada; numeración progresiva por organización y año.';
create index cotizaciones_org_idx on cotizaciones (organization_id);
create unique index cotizaciones_org_anio_consec_uidx on cotizaciones (organization_id, anio, consecutivo);

alter table cotizacion_clientes enable row level security;
alter table cotizaciones enable row level security;

create policy cotizacion_clientes_select on cotizacion_clientes
  for select using (organization_id in (select v2_current_organization_ids()));
create policy cotizacion_clientes_insert on cotizacion_clientes
  for insert with check (organization_id in (select v2_current_organization_ids()));
create policy cotizacion_clientes_update on cotizacion_clientes
  for update using (organization_id in (select v2_current_organization_ids()))
  with check (organization_id in (select v2_current_organization_ids()));

create policy cotizaciones_select on cotizaciones
  for select using (organization_id in (select v2_current_organization_ids()));
create policy cotizaciones_insert on cotizaciones
  for insert with check (organization_id in (select v2_current_organization_ids()));
