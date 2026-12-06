-- Owner catalog, service cost snapshots, configurable request forms and finance summary.
begin;
alter table public.services add column if not exists cost_price numeric(14,2), add column if not exists request_form_config jsonb not null default '{"mode":"diagnostics","fields":[]}'::jsonb;
alter table public.orders add column if not exists service_cost_snapshot numeric(14,2);
alter table public.guest_orders add column if not exists service_cost_snapshot numeric(14,2);
create or replace function private.capture_service_cost_snapshot() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.service_id is not null then
  select s.cost_price into new.service_cost_snapshot from public.services s where s.id=new.service_id;
 else
  new.service_cost_snapshot:=null;
 end if;
 return new;
end; $$;
drop trigger if exists orders_capture_service_cost on public.orders;
create trigger orders_capture_service_cost before insert on public.orders for each row execute function private.capture_service_cost_snapshot();
drop trigger if exists guest_orders_capture_service_cost on public.guest_orders;
create trigger guest_orders_capture_service_cost before insert on public.guest_orders for each row execute function private.capture_service_cost_snapshot();
create or replace function private.admin_move_services_to_category(p_service_ids uuid[],p_category_id uuid) returns integer language plpgsql security definer set search_path='' as $$
declare v_count integer;
begin
 if not private.has_staff_permission('catalog.manage') then raise exception 'permission_denied' using errcode='42501'; end if;
 if p_service_ids is null or cardinality(p_service_ids)=0 or cardinality(p_service_ids)>1000 then raise exception 'invalid_service_selection' using errcode='22023'; end if;
 if p_category_id is null or not exists(select 1 from public.service_categories c where c.id=p_category_id) then raise exception 'invalid_target_category' using errcode='22023'; end if;
 update public.services set category_id=p_category_id,updated_at=now() where id=any(p_service_ids);
 get diagnostics v_count=row_count;
 if v_count<>(select count(distinct x) from unnest(p_service_ids) x) then raise exception 'service_selection_changed' using errcode='P0002'; end if;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
 select auth.uid(),'service.bulk_move','service',s.id,jsonb_build_object('target_category_id',p_category_id,'bulk',true) from public.services s where s.id=any(p_service_ids);
 return v_count;
end; $$;
create or replace function public.admin_move_services_to_category(p_service_ids uuid[],p_category_id uuid) returns integer language sql set search_path='' as $$ select private.admin_move_services_to_category(p_service_ids,p_category_id); $$;
create or replace function private.admin_set_service_cost(p_service_id uuid,p_cost_price numeric) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not private.has_staff_permission('catalog.manage') then raise exception 'permission_denied' using errcode='42501'; end if;
 if p_cost_price is not null and p_cost_price<0 then raise exception 'invalid_cost_price' using errcode='22023'; end if;
 update public.services set cost_price=p_cost_price,updated_at=now() where id=p_service_id;
 if not found then raise exception 'service_not_found' using errcode='P0002'; end if;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'service.cost.update','service',p_service_id,jsonb_build_object('cost_price',p_cost_price));
 return true;
end; $$;
create or replace function public.admin_set_service_cost(p_service_id uuid,p_cost_price numeric) returns boolean language sql set search_path='' as $$ select private.admin_set_service_cost(p_service_id,p_cost_price); $$;
create or replace function private.admin_set_service_request_form(p_service_id uuid,p_config jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare v_fields jsonb;
begin
 if not private.has_staff_permission('catalog.manage') then raise exception 'permission_denied' using errcode='42501'; end if;
 if jsonb_typeof(p_config)<>'object' or coalesce(p_config->>'mode','') not in ('rental','diagnostics','manual','account') or jsonb_typeof(coalesce(p_config->'fields','[]'::jsonb))<>'array' or jsonb_array_length(coalesce(p_config->'fields','[]'::jsonb))>20 then raise exception 'invalid_request_form_config' using errcode='22023'; end if;
 v_fields:=coalesce(p_config->'fields','[]'::jsonb);
 if exists(select 1 from jsonb_array_elements(v_fields) f where jsonb_typeof(f)<>'object' or coalesce(f->>'key','') !~ '^[a-z][a-z0-9_]{1,39}$' or length(coalesce(f->>'label','')) not between 1 and 80 or coalesce(f->>'type','') not in ('text','textarea','select','number','file','phone','imei')) then raise exception 'invalid_request_form_field' using errcode='22023'; end if;
 update public.services set request_form_config=p_config,updated_at=now() where id=p_service_id;
 if not found then raise exception 'service_not_found' using errcode='P0002'; end if;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'service.request_form.update','service',p_service_id,jsonb_build_object('mode',p_config->>'mode','field_count',jsonb_array_length(v_fields)));
 return true;
end; $$;
create or replace function public.admin_set_service_request_form(p_service_id uuid,p_config jsonb) returns boolean language sql set search_path='' as $$ select private.admin_set_service_request_form(p_service_id,p_config); $$;
create or replace function private.admin_finance_summary(p_from timestamptz default null,p_to timestamptz default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_result jsonb;
begin
 if not private.has_staff_permission('catalog.manage') then raise exception 'permission_denied' using errcode='42501'; end if;
 select jsonb_build_object('orders_count',coalesce(sum(g.orders_count),0),'orders_with_unknown_cost',coalesce(sum(g.unknown_cost),0),'by_currency',coalesce(jsonb_agg(jsonb_build_object('currency',g.currency,'orders_count',g.orders_count,'revenue',g.revenue,'cost',g.cost,'gross_profit',g.revenue-g.cost) order by g.currency),'[]'::jsonb))
 into v_result from (
  select x.currency,count(*) orders_count,count(*) filter(where x.cost is null) unknown_cost,coalesce(sum(x.revenue),0) revenue,coalesce(sum(x.cost),0) cost
  from (
   select o.currency,o.quoted_amount revenue,o.service_cost_snapshot cost from public.orders o where o.status='completed' and (p_from is null or o.created_at>=p_from) and (p_to is null or o.created_at<p_to)
   union all
   select g.currency,g.quoted_amount,g.service_cost_snapshot from public.guest_orders g where g.status='completed' and (p_from is null or g.created_at>=p_from) and (p_to is null or g.created_at<p_to)
  ) x group by x.currency
 ) g;
 return coalesce(v_result,jsonb_build_object('orders_count',0,'orders_with_unknown_cost',0,'by_currency','[]'::jsonb));
end; $$;
create or replace function public.admin_finance_summary(p_from timestamptz default null,p_to timestamptz default null) returns jsonb language sql set search_path='' as $$ select private.admin_finance_summary(p_from,p_to); $$;
revoke select on table public.services from anon,authenticated;
grant select (id,category_id,name_ar,name_en,slug,description_ar,description_en,price,currency,estimated_hours,requirements,service_type,status,created_at,updated_at,image_path,provider_id,archived_at,archived_previous_status,archived_by_category_action,request_form_config) on public.services to anon,authenticated;
revoke select on table public.orders from authenticated;
revoke insert on table public.orders from authenticated;
grant select (id,order_number,customer_id,service_id,service_name_snapshot,device_brand,device_model,device_identifier_last4,customer_notes,status,quoted_amount,currency,created_at,updated_at) on public.orders to authenticated;
revoke all on function public.admin_move_services_to_category(uuid[],uuid),public.admin_set_service_cost(uuid,numeric),public.admin_set_service_request_form(uuid,jsonb),public.admin_finance_summary(timestamptz,timestamptz) from public,anon;
grant execute on function public.admin_move_services_to_category(uuid[],uuid),public.admin_set_service_cost(uuid,numeric),public.admin_set_service_request_form(uuid,jsonb),public.admin_finance_summary(timestamptz,timestamptz) to authenticated,service_role;
commit;