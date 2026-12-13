-- Allow signed-in customers to read only their own records through the existing RLS policies.
grant select on table public.orders to authenticated;
grant select on table public.guest_orders to authenticated;
