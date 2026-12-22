-- Crear una organización adicional desde una cuenta que ya existe (la persona ya tiene cuenta y membresías).
-- `v2_register_explotador` solo sirve para el primer registro (crea persona + cuenta). Esta función no toca la persona ni
-- la cuenta: crea la organización, hace a esa persona Gerente General (admin) y le da la prueba gratuita del plan piloto.
-- La llama solo el servidor (llave de servicio) después de comprobar sesión y rol; nadie la ejecuta directo.
create or replace function public.v2_create_organization_for_person(p jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_person uuid := (p ->> 'person_id')::uuid;
  v_org uuid;
  v_nit text := upper(regexp_replace(coalesce(p ->> 'nit', ''), '[\s\-.]', '', 'g'));
  v_trial int := coalesce((p ->> 'trial_days')::int, 15);
begin
  if v_person is null then raise exception 'Falta la persona'; end if;
  if not exists (select 1 from people where id = v_person) then raise exception 'La persona no existe'; end if;
  if v_nit = '' then raise exception 'El NIT es obligatorio'; end if;
  if coalesce(trim(p ->> 'company_name'), '') = '' then raise exception 'El nombre de la organización es obligatorio'; end if;
  if exists (select 1 from organizations where upper(regexp_replace(nit, '[\s\-.]', '', 'g')) = v_nit) then
    raise exception 'Ya existe una organización registrada con ese NIT';
  end if;

  insert into organizations (company_name, nit, nit_type, contact_email, phone)
  values (trim(p ->> 'company_name'), v_nit, nullif(p ->> 'nit_type', ''), nullif(lower(coalesce(p ->> 'email', '')), ''), nullif(p ->> 'phone', ''))
  returning id into v_org;

  insert into memberships (person_id, organization_id, role, status) values (v_person, v_org, 'admin', 'activa');

  insert into subscriptions (organization_id, plan, billing, expires_at, notes)
  values (v_org, 'piloto', 'monthly', now() + make_interval(days => v_trial), 'Prueba gratuita (organización adicional)');

  return jsonb_build_object('person_id', v_person, 'organization_id', v_org);
end;
$function$;

revoke execute on function public.v2_create_organization_for_person(jsonb) from public, anon, authenticated;
