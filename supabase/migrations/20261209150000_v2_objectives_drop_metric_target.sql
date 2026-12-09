-- Skylog V2.0 — SMS-F: los objetivos SMS ya no llevan meta, forma de medición
-- ni unidad propias. Un objetivo es una declaración (SMART) que se mide SOLO a
-- través de los KPI que se le vinculan (sms_objective_indicators); la meta y la
-- unidad viven en cada indicador. Se eliminan las columnas que duplicaban esa
-- información en el objetivo.
alter table public.sms_objectives drop column if exists metric_description;
alter table public.sms_objectives drop column if exists target_value;
alter table public.sms_objectives drop column if exists target_unit;
