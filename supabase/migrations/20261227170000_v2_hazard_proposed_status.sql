-- Skylog V2.0 — SMS · Estado del peligro para permitir que el PILOTO proponga
-- peligros que reconoce en la zona de vuelo. Un peligro propuesto por un piloto
-- queda en 'propuesto' y el gestor SMS lo acepta ('aceptado') o lo rechaza
-- ('rechazado') antes de que cuente oficialmente. Los peligros existentes y los
-- que registra un gestor nacen 'aceptado' (default), así que la columna es
-- aditiva y no cambia el comportamiento actual.
alter table public.hazards
  add column if not exists status text not null default 'aceptado'
  check (status in ('aceptado', 'propuesto', 'rechazado'));

create index if not exists hazards_status_idx on public.hazards (organization_id, status);

comment on column public.hazards.status is
  'aceptado (oficial) | propuesto (por un piloto, pendiente de revisión del gestor) | rechazado. created_by = quién lo propuso/registró.';
