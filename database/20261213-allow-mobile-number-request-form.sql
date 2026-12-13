-- Allow the owner-configurable mobile-number request form.
-- Keep this validator aligned with the client-side request form presets.
create or replace function private.admin_set_service_request_form(p_service_id uuid, p_config jsonb)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_fields jsonb;
begin
  if not private.has_staff_permission('catalog.manage') then
    raise exception 'permission_denied' using errcode='42501';
  end if;
  if jsonb_typeof(p_config)<>'object'
     or coalesce(p_config->>'mode','') not in ('rental','diagnostics','manual','account','serial_code','mobile_number')
     or jsonb_typeof(coalesce(p_config->'fields','[]'::jsonb))<>'array'
     or jsonb_array_length(coalesce(p_config->'fields','[]'::jsonb))>20 then
    raise exception 'invalid_request_form_config' using errcode='22023';
  end if;
  v_fields:=coalesce(p_config->'fields','[]'::jsonb);
  if exists(
    select 1 from jsonb_array_elements(v_fields) f
    where jsonb_typeof(f)<>'object'
       or coalesce(f->>'key','') !~ '^[a-z][a-z0-9_]{1,39}$'
       or length(coalesce(f->>'label','')) not between 1 and 80
       or coalesce(f->>'type','') not in ('text','textarea','select','number','file','phone','imei','url')
  ) then
    raise exception 'invalid_request_form_field' using errcode='22023';
  end if;
  update public.services
  set request_form_config=p_config,updated_at=now()
  where id=p_service_id;
  if not found then
    raise exception 'service_not_found' using errcode='P0002';
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),'service.request_form.update','service',p_service_id,
         jsonb_build_object('mode',p_config->>'mode','field_count',jsonb_array_length(v_fields)));
  return true;
end;
$function$;
