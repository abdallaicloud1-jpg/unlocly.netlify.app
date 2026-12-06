-- Unlocly: safe atomic catalog moves (services, bulk services, category branches)
-- This migration is intended for the development database only.
create or replace function private.admin_move_catalog_items(
  p_service_ids uuid[] default '{}'::uuid[],
  p_category_ids uuid[] default '{}'::uuid[],
  p_destination_category_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_service_count integer := 0;
  v_category_root_count integer := 0;
  v_category_tree_count integer := 0;
  v_requested_services integer := coalesce(cardinality(p_service_ids),0);
  v_requested_categories integer := coalesce(cardinality(p_category_ids),0);
begin
  if not private.has_staff_permission('catalog.manage') then
    raise exception 'permission_denied' using errcode='42501';
  end if;

  if v_requested_services = 0 and v_requested_categories = 0 then
    raise exception 'empty_catalog_selection' using errcode='22023';
  end if;
  if v_requested_services > 1000 or v_requested_categories > 250 then
    raise exception 'catalog_selection_too_large' using errcode='22023';
  end if;
  if (select count(distinct x) from unnest(coalesce(p_service_ids,'{}'::uuid[])) x) <> v_requested_services
     or (select count(distinct x) from unnest(coalesce(p_category_ids,'{}'::uuid[])) x) <> v_requested_categories then
    raise exception 'duplicate_catalog_selection' using errcode='22023';
  end if;

  if p_destination_category_id is not null and not exists (
    select 1 from public.service_categories
    where id = p_destination_category_id and archived_at is null
  ) then
    raise exception 'destination_category_unavailable' using errcode='22023';
  end if;

  if v_requested_categories > 0 then
    if exists (
      select 1 from unnest(p_category_ids) selected(id)
      left join public.service_categories c on c.id = selected.id
      where c.id is null or c.archived_at is not null
    ) then
      raise exception 'selected_category_unavailable' using errcode='P0002';
    end if;

    -- Do not accept overlapping selections (a selected branch and one of its descendants).
    if exists (
      with recursive descendants(root_id,id) as (
        select id,id from unnest(p_category_ids) selected(id)
        union all
        select d.root_id, child.id
        from descendants d
        join public.service_categories child on child.parent_id = d.id
      )
      select 1
      from descendants d
      join unnest(p_category_ids) selected(id) on selected.id = d.id
      where d.root_id <> d.id
    ) then
      raise exception 'overlapping_category_selection' using errcode='22023';
    end if;

    -- A destination cannot be inside any branch being moved.
    if p_destination_category_id is not null and exists (
      with recursive descendants(id) as (
        select id from unnest(p_category_ids) selected(id)
        union all
        select child.id
        from public.service_categories child
        join descendants d on child.parent_id = d.id
      )
      select 1 from descendants where id = p_destination_category_id
    ) then
      raise exception 'category_cycle_not_allowed' using errcode='22023';
    end if;

    with recursive descendants(id) as (
      select id from unnest(p_category_ids) selected(id)
      union
      select child.id
      from public.service_categories child
      join descendants d on child.parent_id = d.id
    )
    select count(*) into v_category_tree_count from descendants;

    update public.service_categories
       set parent_id = p_destination_category_id
     where id = any(p_category_ids)
       and parent_id is distinct from p_destination_category_id;
    get diagnostics v_category_root_count = row_count;

    if v_category_root_count = 0 and v_requested_services = 0 then
      raise exception 'catalog_destination_unchanged' using errcode='22023';
    end if;

    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    select auth.uid(),'category.branch.move','service_category',c.id,
           jsonb_build_object('destination_category_id',p_destination_category_id,
                              'branch_category_count',v_category_tree_count)
    from public.service_categories c
    where c.id = any(p_category_ids);
  end if;

  if v_requested_services > 0 then
    if exists (
      select 1 from unnest(p_service_ids) selected(id)
      left join public.services s on s.id = selected.id
      where s.id is null or s.archived_at is not null
    ) then
      raise exception 'selected_service_unavailable' using errcode='P0002';
    end if;

    update public.services
       set category_id = p_destination_category_id,
           updated_at = now()
     where id = any(p_service_ids)
       and category_id is distinct from p_destination_category_id;
    get diagnostics v_service_count = row_count;

    if v_service_count = 0 and v_category_root_count = 0 then
      raise exception 'catalog_destination_unchanged' using errcode='22023';
    end if;

    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    select auth.uid(),'service.bulk.move','service',s.id,
           jsonb_build_object('destination_category_id',p_destination_category_id,'bulk',v_requested_services > 1)
    from public.services s
    where s.id = any(p_service_ids);
  end if;

  return jsonb_build_object(
    'services_moved',v_service_count,
    'category_roots_moved',v_category_root_count,
    'categories_in_moved_branches',v_category_tree_count
  );
end;
$function$;

create or replace function public.admin_move_catalog_items(
  p_service_ids uuid[] default '{}'::uuid[],
  p_category_ids uuid[] default '{}'::uuid[],
  p_destination_category_id uuid default null
)
returns jsonb
language sql
security definer
set search_path = ''
as $function$
  select private.admin_move_catalog_items(p_service_ids,p_category_ids,p_destination_category_id);
$function$;

revoke all on function private.admin_move_catalog_items(uuid[],uuid[],uuid) from public, anon, authenticated;
revoke all on function public.admin_move_catalog_items(uuid[],uuid[],uuid) from public, anon;
grant execute on function public.admin_move_catalog_items(uuid[],uuid[],uuid) to authenticated;
