-- Skylog V2.0 — Opción B: logs DJI auto-subidos desde el teléfono del operador
-- (la app BitaFly lee la carpeta Android/data/dji.go.v5/files/FlightRecord y los
-- sube). Esta tabla es la BANDEJA DE PENDIENTES: cada log subido queda aquí
-- PRE-CRUZADO con la misión programada (por serial de aeronave + día + coords de
-- despegue dentro de la zona), SIN crear todavía el vuelo. El operador lo revisa
-- en Bitácora (ajusta condición visual) y confirma → recién ahí se crea el vuelo
-- con el chequeo §100.540 (F5) intacto. Así la auto-subida no salta la revisión
-- humana en un producto regulatorio.
--
-- El .txt crudo se guarda en R2 (bucket privado 'documents', clave en storage_key)
-- para poder re-parsearlo al confirmar. Idempotencia: (organization_id,
-- file_sha256) único → re-subir el mismo archivo no duplica.
--
-- Regla del proyecto: tabla nueva = RLS + organization_id + política en la misma
-- migración. Aquí RLS con una política de SELECT (el operador que subió + los
-- gestores de la org pueden ver sus pendientes); la escritura la hace solo la API
-- con service role (createAdminClient), que omite RLS — así la ruta de R2 y los
-- datos parseados no quedan expuestos a lectura/escritura directa por el cliente.
create table dji_sync_imports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  uploaded_by uuid references people(id) on delete set null,
  file_sha256 text not null,
  storage_key text not null,
  file_name text,
  -- Resumen parseado del log (se re-parsea del .txt al confirmar; esto es para la pantalla de revisión).
  takeoff_at timestamptz,
  landing_at timestamptz,
  total_time numeric,
  aircraft_serial text,
  aircraft_id uuid references aircraft(id) on delete set null,
  aircraft_model text,
  battery_serial text,
  battery_cycles integer,
  takeoff_lat double precision,
  takeoff_lng double precision,
  -- Cruce con "lo programado".
  mission_id uuid references missions(id) on delete set null,
  match_status text not null default 'sin_serial'
    check (match_status in ('matched', 'sin_mision', 'sin_serial', 'fuera_de_flota')),
  status text not null default 'pendiente'
    check (status in ('pendiente', 'confirmado', 'descartado')),
  flight_id uuid references flights(id) on delete set null,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table dji_sync_imports is 'Bandeja de logs DJI auto-subidos desde el teléfono del operador (Opción B), pre-cruzados con la misión programada. No es el vuelo: el operador confirma y recién ahí se crea el vuelo (§100.540). El .txt crudo vive en R2 (documents/storage_key).';
comment on column dji_sync_imports.match_status is 'matched=cruzó misión; sin_mision=aeronave de la flota pero sin misión ese día/zona; fuera_de_flota=serial no registrado en la org; sin_serial=el log no trae serial.';

-- Idempotencia: el mismo archivo no se registra dos veces en la misma organización.
create unique index dji_sync_imports_org_sha_uidx on dji_sync_imports (organization_id, file_sha256);
create index dji_sync_imports_org_status_idx on dji_sync_imports (organization_id, status);
create index dji_sync_imports_mission_idx on dji_sync_imports (mission_id);

alter table dji_sync_imports enable row level security;

-- Lectura: el operador que subió el log y los gestores de la organización ven los
-- pendientes (mismo criterio que missions/flights). La escritura es solo por
-- service role desde la API (no hay política de insert/update/delete a propósito).
create policy dji_sync_imports_select on dji_sync_imports
  for select using (
    uploaded_by = v2_current_person_id()
    or v2_is_duty_manager(organization_id)
  );
