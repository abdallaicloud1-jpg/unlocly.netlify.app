-- Fix the registered-customer order list used by the owner dashboard.
-- auth.users.email is varchar(255), but the RETURNS TABLE contract declares text.
create or replace function private.admin_list_orders()
returns table(
  id uuid,
  order_number bigint,
  customer_id uuid,
  customer_name text,
  customer_email text,
  service_name text,
  device_model text,
  status text,
  quoted_amount numeric,
  currency text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not private.has_staff_permission('orders.manage') then
    raise exception 'permission_denied' using errcode='42501';
  end if;
  return query
  select
    o.id,
    o.order_number,
    o.customer_id,
    p.display_name::text,
    au.email::text,
    o.service_name_snapshot::text,
    o.device_model::text,
    o.status::text,
    o.quoted_amount,
    o.currency::text,
    o.created_at
  from public.orders o
  join auth.users au on au.id=o.customer_id
  left join public.profiles p on p.id=o.customer_id
  order by o.created_at desc
  limit 300;
end;
$function$;
