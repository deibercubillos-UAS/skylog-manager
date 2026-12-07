-- Elimina el índice duplicado de memberships.
--
-- La tabla tenía dos índices UNIQUE idénticos sobre (person_id, organization_id)
-- WHERE status = 'activa':
--   - memberships_person_org_active_uidx  <- definido en la migración 20260906182921 (se conserva)
--   - memberships_active_person_org_idx   <- huérfano, no vive en ninguna migración (se elimina)
--
-- Ambos tienen exactamente la misma definición y ninguno respalda una constraint
-- (verificado en producción vía pg_constraint). El duplicado solo ocupa espacio y
-- obliga a mantener dos índices en cada escritura. Detectado por el advisor
-- duplicate_index de Supabase (2026-12-07).

drop index if exists public.memberships_active_person_org_idx;
