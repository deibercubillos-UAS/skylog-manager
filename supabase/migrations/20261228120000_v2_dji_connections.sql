-- Skylog V2.0 — Conexión a la cuenta DJI Fly del operador (bóveda de credenciales).
-- Guarda la cuenta DJI y su contraseña CIFRADA (AES-256-GCM con DJI_CREDENTIALS_KEY,
-- ver src/lib/v2/credentialVault.js) para que, más adelante, un servicio aparte
-- descargue los registros de vuelo del operador. El usuario da consentimiento
-- explícito del uso (se registra versión y fecha) y puede revocar en cualquier
-- momento.
--
-- Regla del proyecto: tabla nueva = RLS + organization_id + política en la misma
-- migración. AQUÍ la RLS se habilita SIN políticas a propósito: es una tabla de
-- secretos; ningún cliente (anon/authenticated) la lee ni escribe directamente.
-- Todo acceso pasa por la API con service role (createAdminClient), que omite RLS.
-- Así la contraseña cifrada nunca viaja al navegador.
create table dji_connections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  person_id uuid not null references people(id) on delete cascade,
  dji_account text not null,
  secret_enc text not null,
  consent_version text not null,
  consent_accepted_at timestamptz not null default now(),
  status text not null default 'conectado' check (status in ('conectado', 'revocado', 'error')),
  last_sync_at timestamptz,
  last_error text,
  created_by uuid references people(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table dji_connections is 'Conexión DJI Fly del operador: cuenta + contraseña cifrada (AES-256-GCM). Solo accesible por service role; RLS sin políticas a propósito.';
comment on column dji_connections.secret_enc is 'Contraseña DJI cifrada con DJI_CREDENTIALS_KEY (blob base64 DJIV1). Nunca se envía al cliente.';
create unique index dji_connections_org_person_uidx on dji_connections (organization_id, person_id);
create index dji_connections_org_idx on dji_connections (organization_id);

alter table dji_connections enable row level security;
-- Intencionalmente sin políticas: acceso exclusivo por service role.
