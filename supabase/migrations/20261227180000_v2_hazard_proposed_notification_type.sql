-- Skylog V2.0 — nuevo tipo de notificación: peligro propuesto. Cuando un PILOTO
-- propone un peligro que reconoce en la zona, se avisa por la campana al gestor
-- SMS para que lo revise (acepte o rechace) en Gestión del riesgo. Migración
-- aditiva: solo amplía el CHECK de `notifications.type`.
alter table notifications drop constraint if exists notifications_type_check;
alter table notifications
  add constraint notifications_type_check
  check (type in ('mision_programada', 'mision_recordatorio', 'manual_publicado', 'miembro_nuevo', 'sms_reporte', 'sms_caso_asignado', 'sms_plazo', 'custodia_abierta', 'vencimiento', 'anuncio', 'sistema', 'zona_excursion', 'sms_riesgo_aprobacion', 'sms_peligro_propuesto'));
