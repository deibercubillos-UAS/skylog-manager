-- Cotizaciones: guardar el formulario completo para poder reabrir y editar una
-- cotización anterior (cliente, fechas, validez, IVA, ítems, condiciones, notas, firma).
alter table cotizaciones add column if not exists form jsonb;
comment on column cotizaciones.form is 'Instantánea completa del formulario, para reabrir/editar la cotización.';
