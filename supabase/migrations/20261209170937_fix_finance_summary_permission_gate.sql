create or replace function private.admin_finance_summary(
 p_from timestamptz default null,
 p_to timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
 v_result jsonb;
begin
 if not private.has_staff_permission('finance.manage') then
  raise exception 'permission_denied' using errcode='42501';
 end if;
 select jsonb_build_object(
  'orders_count',coalesce(sum(g.orders_count),0),
  'orders_with_unknown_cost',coalesce(sum(g.unknown_cost),0),
  'by_currency',coalesce(jsonb_agg(jsonb_build_object(
   'currency',g.currency,'orders_count',g.orders_count,
   'revenue',g.revenue,'cost',g.cost,'gross_profit',g.revenue-g.cost
  ) order by g.currency),'[]'::jsonb)
 ) into v_result
 from (
  select x.currency,count(*) orders_count,
   count(*) filter(where x.cost is null) unknown_cost,
   coalesce(sum(x.revenue),0) revenue,
   coalesce(sum(x.cost),0) cost
  from (
   select o.currency,o.quoted_amount revenue,o.service_cost_snapshot cost
   from public.orders o where o.status='completed'
    and (p_from is null or o.created_at>=p_from)
    and (p_to is null or o.created_at<p_to)
   union all
   select g.currency,g.quoted_amount,g.service_cost_snapshot
   from public.guest_orders g where g.status='completed'
    and (p_from is null or g.created_at>=p_from)
    and (p_to is null or g.created_at<p_to)
  ) x group by x.currency
 ) g;
 return coalesce(v_result,jsonb_build_object(
  'orders_count',0,'orders_with_unknown_cost',0,'by_currency','[]'::jsonb
 ));
end;
$$;
