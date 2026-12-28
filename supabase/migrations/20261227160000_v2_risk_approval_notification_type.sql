-- Skylog V2.0 — nuevo tipo de notificación: riesgo por aprobar. Cuando un peligro
-- se evalúa y su zona efectiva exige aprobación (approval_rules distinto de
-- 'auto'), se avisa por la campana al rol/comité aprobador para que registre la
-- aceptación en Gestión del riesgo. Migración aditiva: solo amplía el CHECK de
-- `notifications.type` (mismo patrón que 20261127140000).
alter table notifications drop constraint if exists notifications_type_check;
alter table notifications
  add constraint notifications_type_check
  check (type in ('mision_programada', 'mision_recordatorio', 'manual_publicado', 'miembro_nuevo', 'sms_reporte', 'sms_caso_asignado', 'sms_plazo', 'custodia_abierta', 'vencimiento', 'anuncio', 'sistema', 'zona_excursion', 'sms_riesgo_aprobacion'));
