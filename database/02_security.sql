begin;

create or replace function public.current_access_role()
returns text
language sql stable security definer
set search_path = public
as $$
  select r.code
  from users u
  join user_roles ur on ur.user_id = u.id
  join ref_access_roles r on r.id = ur.access_role_id
  where u.auth_user_id = auth.uid()
  order by case r.code
             when 'developer'         then 1
             when 'top_management'    then 2
             when 'site_manager'      then 3
             when 'operating_company' then 4
             else 9 end
  limit 1;
$$;
grant execute on function public.current_access_role() to anon, authenticated;

create or replace function public.sync_app_metadata_role(p_auth_user uuid)
returns void
language plpgsql security definer
set search_path = public, auth
as $$
declare v_role text;
begin
  if p_auth_user is null then return; end if;
  select r.code into v_role
  from users u
  join user_roles ur on ur.user_id = u.id
  join ref_access_roles r on r.id = ur.access_role_id
  where u.auth_user_id = p_auth_user
  order by case r.code when 'developer' then 1 when 'top_management' then 2
                       when 'site_manager' then 3 when 'operating_company' then 4 else 9 end
  limit 1;

  update auth.users
     set raw_app_meta_data = case
           when v_role is null then coalesce(raw_app_meta_data, '{}'::jsonb) - 'role'
           else coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', v_role)
         end
   where id = p_auth_user;
end $$;
revoke all on function public.sync_app_metadata_role(uuid) from public, anon, authenticated;

create or replace function public.trg_user_roles_sync_app_meta()
returns trigger
language plpgsql security definer
set search_path = public, auth
as $$
declare v_uid uuid;
begin
  select auth_user_id into v_uid from users
   where id = case when tg_op = 'DELETE' then old.user_id else new.user_id end;
  perform public.sync_app_metadata_role(v_uid);
  return null;
end $$;
revoke all on function public.trg_user_roles_sync_app_meta() from public, anon, authenticated;

drop trigger if exists user_roles_sync_app_meta on public.user_roles;
create trigger user_roles_sync_app_meta
  after insert or update or delete on public.user_roles
  for each row execute function public.trg_user_roles_sync_app_meta();

create or replace function public.trg_users_sync_app_meta()
returns trigger
language plpgsql security definer
set search_path = public, auth
as $$
begin
  if tg_op = 'UPDATE' and old.auth_user_id is distinct from new.auth_user_id then
    perform public.sync_app_metadata_role(old.auth_user_id);
  end if;
  perform public.sync_app_metadata_role(new.auth_user_id);
  return null;
end $$;
revoke all on function public.trg_users_sync_app_meta() from public, anon, authenticated;

drop trigger if exists users_sync_app_meta on public.users;
create trigger users_sync_app_meta
  after insert or update of auth_user_id on public.users
  for each row execute function public.trg_users_sync_app_meta();

select public.sync_app_metadata_role(auth_user_id)
from public.users where auth_user_id is not null;

create or replace function public.users_guard_protected_cols()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return new; end if;
  if (select has_access_role('top_management'::text))
     or (select has_access_role('developer'::text)) then return new; end if;

  if new.access_role  is distinct from old.access_role
  or new.mgmt_level   is distinct from old.mgmt_level
  or new.package_id   is distinct from old.package_id
  or new.status       is distinct from old.status
  or new.auth_user_id is distinct from old.auth_user_id
  or new.code         is distinct from old.code
  or new.employee_id  is distinct from old.employee_id
  or new.created_by   is distinct from old.created_by then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.users_guard_protected_cols() from public, anon, authenticated;

drop trigger if exists users_guard_protected_cols on public.users;
create trigger users_guard_protected_cols
  before update on public.users
  for each row execute function public.users_guard_protected_cols();

commit;

begin;

create or replace function pg_temp.swap_role_expr(x text) returns text
language plpgsql as $$
declare y text := x;
begin
  if y is null then return null; end if;
  y := regexp_replace(y,
    '\(\(\( SELECT auth\.jwt\(\) AS jwt\) -> ''user_metadata''::text\) ->> ''role''::text\)',
    '( SELECT public.current_access_role() AS current_access_role)', 'g');
  y := regexp_replace(y,
    '\(\(auth\.jwt\(\) -> ''user_metadata''::text\) ->> ''role''::text\)',
    '( SELECT public.current_access_role() AS current_access_role)', 'g');
  y := regexp_replace(y,
    'has_capability\((''[^'']*''::text)\)', 'has_capability(\1, NULL::uuid)', 'g');
  return y;
end $$;

do $$
declare r record; nq text; nw text; n int := 0; v_left int;
begin
  for r in
    select * from pg_policies
    where schemaname = 'public'
      and (coalesce(qual,'') || coalesce(with_check,'')) ilike '%user_metadata%'
    order by tablename, policyname
  loop
    nq := pg_temp.swap_role_expr(r.qual);
    nw := pg_temp.swap_role_expr(r.with_check);
    execute 'alter policy ' || quote_ident(r.policyname)
         || ' on ' || quote_ident(r.schemaname) || '.' || quote_ident(r.tablename)
         || case when nq is not null then ' using (' || nq || ')' else '' end
         || case when nw is not null then ' with check (' || nw || ')' else '' end;
    n := n + 1;
  end loop;

  select count(*) into v_left from pg_policies
   where (coalesce(qual,'') || coalesce(with_check,'')) ilike '%user_metadata%';
  if v_left > 0 then
    raise exception 'user_metadata still referenced by % policies', v_left;
  end if;
  raise notice '% policies updated', n;
end $$;

commit;
