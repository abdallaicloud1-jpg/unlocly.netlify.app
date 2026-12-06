alter table public.orders
  add column if not exists response_code text,
  add column if not exists response_message text,
  add column if not exists responded_at timestamptz;

create or replace function private.admin_get_order_detail(p_order_id uuid)
returns table(
  id uuid, order_number bigint, customer_name text, customer_email text, customer_phone text,
  service_name text, device_brand text, device_model text, device_identifier_last4 text,
  customer_notes text, response_code text, response_message text, responded_at timestamptz,
  status text, created_at timestamptz
)
language plpgsql security definer set search_path = ''
as $function$
begin
  if not private.has_staff_permission('orders.manage') then
    raise exception 'permission_denied' using errcode='42501';
  end if;
  return query
  select o.id,o.order_number,p.display_name,au.email,
         nullif(substring(coalesce(o.customer_notes,'') from 'رقم التواصل: ([^\n]+)'), ''),
         o.service_name_snapshot,o.device_brand,o.device_model,o.device_identifier_last4,
         o.customer_notes,o.response_code,o.response_message,o.responded_at,o.status,o.created_at
  from public.orders o
  join auth.users au on au.id=o.customer_id
  left join public.profiles p on p.id=o.customer_id
  where o.id=p_order_id;
  if not found then raise exception 'order_not_found' using errcode='P0002'; end if;
end;
$function$;

create or replace function public.admin_get_order_detail(p_order_id uuid)
returns table(
  id uuid, order_number bigint, customer_name text, customer_email text, customer_phone text,
  service_name text, device_brand text, device_model text, device_identifier_last4 text,
  customer_notes text, response_code text, response_message text, responded_at timestamptz,
  status text, created_at timestamptz
)
language sql security definer set search_path = ''
as $function$ select * from private.admin_get_order_detail(p_order_id); $function$;

create or replace function private.admin_reply_order(p_order_id uuid,p_response_code text,p_response_message text default null)
returns boolean
language plpgsql security definer set search_path = ''
as $function$
declare
  v_code text := nullif(trim(coalesce(p_response_code,'')),'');
  v_message text := nullif(trim(coalesce(p_response_message,'')),'');
begin
  if not private.has_staff_permission('orders.manage') then
    raise exception 'permission_denied' using errcode='42501';
  end if;
  if v_code is null then raise exception 'response_code_required' using errcode='22023'; end if;
  if length(v_code)>2000 or length(coalesce(v_message,''))>1200 then
    raise exception 'response_too_long' using errcode='22023';
  end if;
  update public.orders set response_code=v_code,response_message=v_message,responded_at=now(),updated_at=now()
  where id=p_order_id;
  if not found then raise exception 'order_not_found' using errcode='P0002'; end if;
  return true;
end;
$function$;

create or replace function public.admin_reply_order(p_order_id uuid,p_response_code text,p_response_message text default null)
returns boolean
language sql security definer set search_path = ''
as $function$ select private.admin_reply_order(p_order_id,p_response_code,p_response_message); $function$;

create or replace function private.get_my_order_responses()
returns table(order_id uuid,order_number bigint,service_name text,response_code text,response_message text,responded_at timestamptz)
language sql stable security definer set search_path = ''
as $function$
  select o.id,o.order_number,o.service_name_snapshot,o.response_code,o.response_message,o.responded_at
  from public.orders o
  where o.customer_id=(select auth.uid()) and o.response_code is not null
  order by o.responded_at desc limit 100;
$function$;

create or replace function public.get_my_order_responses()
returns table(order_id uuid,order_number bigint,service_name text,response_code text,response_message text,responded_at timestamptz)
language sql stable security definer set search_path = ''
as $function$ select * from private.get_my_order_responses(); $function$;

revoke all on function private.admin_get_order_detail(uuid) from public,anon,authenticated;
revoke all on function private.admin_reply_order(uuid,text,text) from public,anon,authenticated;
revoke all on function private.get_my_order_responses() from public,anon,authenticated;
revoke all on function public.admin_get_order_detail(uuid) from public,anon;
revoke all on function public.admin_reply_order(uuid,text,text) from public,anon;
revoke all on function public.get_my_order_responses() from public,anon;
grant execute on function public.admin_get_order_detail(uuid) to authenticated;
grant execute on function public.admin_reply_order(uuid,text,text) to authenticated;
grant execute on function public.get_my_order_responses() to authenticated;
