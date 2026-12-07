-- Rendimiento RLS: envuelve auth.uid() en (select auth.uid()) para que se evalúe
-- una sola vez por consulta en lugar de una vez por fila (advisor auth_rls_initplan
-- de Supabase, 2026-12-07). La lógica de cada política no cambia; solo cómo la
-- evalúa el planner. Se usa ALTER POLICY para no alterar comando, roles ni permisividad.

alter policy accounts_select_own on public.accounts
  using (auth_user_id = (select auth.uid()));

alter policy colombia_geo_select on public.colombia_geo
  using ((select auth.uid()) is not null);

alter policy pending_subscriptions_select_own on public.pending_subscriptions
  using (
    organization_id in (
      select m.organization_id
      from memberships m
      join accounts a on a.person_id = m.person_id
      where a.auth_user_id = (select auth.uid())
        and m.status = 'activa'
    )
  );
