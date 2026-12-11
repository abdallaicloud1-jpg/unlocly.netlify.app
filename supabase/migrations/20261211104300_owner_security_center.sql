-- Owner Security Center: read-only session inventory and owner-only security event log.
-- Additive migration: no customer, order, wallet, or catalog data is modified.

create or replace function public.owner_security_get_sessions()
returns table (
  session_id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  refreshed_at timestamp without time zone,
  user_agent text,
  ip_address text,
  assurance_level text,
  is_current boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_current_session text := auth.jwt() ->> 'session_id';
begin
  if v_user_id is null or not private.is_owner() then
    raise exception 'owner_only' using errcode = '42501';
  end if;

  return query
  select
    s.id,
    s.created_at,
    s.updated_at,
    s.refreshed_at,
    s.user_agent,
    s.ip::text,
    s.aal::text,
    (s.id::text = v_current_session)
  from auth.sessions s
  where s.user_id = v_user_id
  order by s.updated_at desc
  limit 50;
end;
$function$;

create or replace function public.owner_security_record_event(
  p_action text,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_metadata jsonb;
begin
  if auth.uid() is null or not private.is_owner() then
    raise exception 'owner_only' using errcode = '42501';
  end if;

  if p_action not in (
    'owner_login_success',
    'owner_session_revoke_others',
    'owner_logout',
    'owner_mfa_started',
    'owner_mfa_verified',
    'owner_mfa_removed'
  ) then
    raise exception 'invalid_security_event';
  end if;

  v_metadata := jsonb_strip_nulls(jsonb_build_object(
    'user_agent', left(coalesce(p_metadata ->> 'user_agent', ''), 512),
    'device', left(coalesce(p_metadata ->> 'device', ''), 120),
    'route', left(coalesce(p_metadata ->> 'route', ''), 80)
  ));

  insert into public.audit_logs(actor_id, action, entity_type, metadata)
  values (auth.uid(), p_action, 'auth', v_metadata);
end;
$function$;

create or replace function public.owner_security_get_events(p_limit integer default 50)
returns table (
  event_id uuid,
  action text,
  created_at timestamptz,
  metadata jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or not private.is_owner() then
    raise exception 'owner_only' using errcode = '42501';
  end if;

  return query
  select a.id, a.action, a.created_at, a.metadata
  from public.audit_logs a
  where a.actor_id = auth.uid()
    and a.entity_type = 'auth'
    and a.action in ('owner_login_success','owner_session_revoke_others','owner_logout','owner_mfa_started','owner_mfa_verified','owner_mfa_removed')
  order by a.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 100));
end;
$function$;

revoke all on function public.owner_security_get_sessions() from public, anon;
revoke all on function public.owner_security_record_event(text, jsonb) from public, anon;
revoke all on function public.owner_security_get_events(integer) from public, anon;

grant execute on function public.owner_security_get_sessions() to authenticated;
grant execute on function public.owner_security_record_event(text, jsonb) to authenticated;
grant execute on function public.owner_security_get_events(integer) to authenticated;
