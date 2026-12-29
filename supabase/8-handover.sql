-- Run once after 7-platform.sql. Running it again changes nothing.
-- An owner can only step down, or be removed, while another owner is really there: signed in at least once and not paused.
-- An invitation that nobody has accepted does not count, so a handover can never lock everyone out.
create or replace function public.user_set_role(p_user uuid, p_role text) returns void language plpgsql security definer set search_path = '' as $$
declare before text;
begin
  perform private.need('users.manage');
  perform pg_advisory_xact_lock(7203002);
  select role into before from private.user_roles where user_id = p_user;
  if before = 'owner' and p_role is distinct from 'owner' then
    if not exists (select 1 from private.user_roles r where r.role = 'owner' and r.user_id <> p_user) then raise exception 'last_owner' using errcode = 'PT409'; end if;
    -- An invited owner who never signed in may be taken back; an owner in use needs an active successor.
    if exists (select 1 from auth.users where id = p_user and last_sign_in_at is not null) and not exists (
      select 1 from private.user_roles r join auth.users u on u.id = r.user_id
      where r.role = 'owner' and r.user_id <> p_user and u.last_sign_in_at is not null and (u.banned_until is null or u.banned_until <= now())) then
      raise exception 'no_active_owner' using errcode = 'PT409';
    end if;
  end if;
  if p_role is null then delete from private.user_roles where user_id = p_user;
  else insert into private.user_roles (user_id, role, granted_by) values (p_user, p_role, (select auth.uid()))
    on conflict (user_id) do update set role = excluded.role, granted_by = excluded.granted_by, granted_at = now(); end if;
  perform private.log('set_role', 'user', p_user, jsonb_build_object('from', before, 'to', p_role));
exception when check_violation or foreign_key_violation then raise exception 'invalid_role' using errcode = 'PT400';
end $$;
revoke all on function public.user_set_role(uuid, text) from public, anon;
grant execute on function public.user_set_role(uuid, text) to authenticated;
