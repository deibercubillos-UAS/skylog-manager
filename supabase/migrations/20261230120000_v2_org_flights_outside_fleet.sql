-- Organizaciones que pueden cargar vuelos de drones que NO están registrados en su flota (p. ej. la propia BitaFly, que vuela
-- equipos de terceros). Con la marca activa, importar un log DJI cuyo serial no está en la flota ya no se bloquea: el vuelo se
-- guarda sin aeronave (no suma horas a ninguna) y el serial del log queda anotado en las notas del vuelo.
-- Por defecto está apagada: el cruce por serial sigue protegiendo a las demás organizaciones (decisión D4/D5).
alter table public.organizations
  add column if not exists allow_flights_outside_fleet boolean not null default false;

comment on column public.organizations.allow_flights_outside_fleet is
  'true = se pueden cargar vuelos de equipos fuera de la flota registrada (sin cruce obligatorio por serial).';

-- BitaFly (NIT 1030663687).
update public.organizations
   set allow_flights_outside_fleet = true
 where regexp_replace(coalesce(nit, ''), '[^0-9A-Za-z]', '', 'g') = '1030663687';
