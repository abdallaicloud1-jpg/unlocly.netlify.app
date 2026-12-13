-- Restore customer-facing service catalog reads without exposing inactive or archived rows.
grant select on table public.services to anon, authenticated;

-- Align varchar-backed source columns with the TEXT return contracts exposed by PostgREST.
create or replace function private.admin_list_customers()
returns table(user_id uuid, email text, display_name text, phone text, account_status text, created_at timestamptz)
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not private.has_staff_permission('customers.view') then
    raise exception 'permission_denied' using errcode='42501';
  end if;
  return query
  select p.id, au.email::text, p.display_name::text, p.phone::text, p.account_status::text, p.created_at
  from public.profiles p
  join auth.users au on au.id=p.id
  order by p.created_at desc
  limit 500;
end;
$function$;

create or replace function private.admin_list_deposits()
returns table(id uuid, customer_id uuid, customer_name text, customer_email text, amount numeric, currency text, payment_method text, proof_path text, status text, created_at timestamptz)
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not private.has_staff_permission('finance.manage') then
    raise exception 'permission_denied' using errcode='42501';
  end if;
  return query
  select d.id, d.customer_id, p.display_name::text, au.email::text, d.amount, d.currency::text,
         d.payment_method::text, d.proof_path::text, d.status::text, d.created_at
  from public.deposit_requests d
  join auth.users au on au.id=d.customer_id
  left join public.profiles p on p.id=d.customer_id
  order by d.created_at desc
  limit 300;
end;
$function$;

create or replace function private.admin_list_staff()
returns table(user_id uuid, email text, display_name text, role text, permissions jsonb, is_active boolean, created_at timestamptz)
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not private.has_staff_permission('staff.manage') then
    raise exception 'permission_denied' using errcode='42501';
  end if;
  return query
  select sm.user_id, au.email::text, p.display_name::text, sm.role::text, sm.permissions, sm.is_active, sm.created_at
  from private.staff_members sm
  join auth.users au on au.id=sm.user_id
  left join public.profiles p on p.id=sm.user_id
  order by sm.created_at;
end;
$function$;

create or replace function public.owner_list_service_passports()
returns table(id uuid, customer_id uuid, customer_name text, customer_email text, order_id uuid, service_kind text, title text, reference_code text, status text, started_at timestamptz, expires_at timestamptz, customer_note text, owner_note text, created_at timestamptz)
language plpgsql
security definer
set search_path to 'public', 'private', 'auth'
as $function$
begin
  if not private.is_owner() then raise exception 'owner_access_required'; end if;
  return query
  select p.id, p.customer_id, pr.display_name::text, au.email::text, p.order_id,
         p.service_kind::text, p.title::text, p.reference_code::text, p.status::text,
         p.started_at, p.expires_at, p.customer_note::text, p.owner_note::text, p.created_at
  from public.customer_service_passports p
  left join public.profiles pr on pr.id=p.customer_id
  left join auth.users au on au.id=p.customer_id
  order by p.created_at desc
  limit 1000;
end;
$function$;

create or replace function public.owner_list_technicians()
returns table(user_id uuid, email text, display_name text, role text, is_active boolean, permissions jsonb)
language plpgsql
security definer
set search_path to 'public', 'private', 'auth'
as $function$
begin
  if not private.is_owner() then raise exception 'owner_access_required'; end if;
  return query
  select sm.user_id, au.email::text, coalesce(pr.display_name::text,''), sm.role::text, sm.is_active, sm.permissions
  from private.staff_members sm
  left join auth.users au on au.id=sm.user_id
  left join public.profiles pr on pr.id=sm.user_id
  where sm.role in ('technician','support','manager')
  order by sm.created_at desc;
end;
$function$;
