begin;

-- Extend the existing category model; parent_id already exists in service_categories.
create or replace function private.admin_save_category(
  p_category_id uuid,
  p_name_ar text,
  p_name_en text,
  p_description_ar text,
  p_slug text,
  p_sort_order integer,
  p_is_active boolean,
  p_parent_id uuid
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_id uuid;
  v_cycle boolean := false;
begin
  if not private.has_staff_permission('catalog.manage') then
    raise exception 'permission_denied' using errcode='42501';
  end if;

  if nullif(trim(coalesce(p_name_ar,'')),'') is null
     or length(p_name_ar)>100
     or nullif(trim(coalesce(p_slug,'')),'') is null
     or p_slug !~ '^[a-z0-9-]{2,80}$'
     or coalesce(p_sort_order,0)<0
     or p_sort_order>10000 then
    raise exception 'invalid_category' using errcode='22023';
  end if;

  if p_parent_id is not null and not exists (
    select 1 from public.service_categories where id=p_parent_id
  ) then
    raise exception 'parent_category_not_found' using errcode='P0002';
  end if;

  if p_category_id is not null and p_parent_id is not null then
    with recursive descendants(id) as (
      select id from public.service_categories where id=p_category_id
      union all
      select child.id
      from public.service_categories child
      join descendants parent on child.parent_id=parent.id
    )
    select exists(select 1 from descendants where id=p_parent_id)
      into v_cycle;

    if v_cycle then
      raise exception 'category_cycle_not_allowed' using errcode='22023';
    end if;
  end if;

  if p_category_id is null then
    insert into public.service_categories(
      name_ar,name_en,description_ar,slug,sort_order,is_active,parent_id
    )
    values(
      trim(p_name_ar),
      nullif(trim(coalesce(p_name_en,'')),''),
      nullif(trim(coalesce(p_description_ar,'')),''),
      p_slug,
      p_sort_order,
      coalesce(p_is_active,true),
      p_parent_id
    )
    returning id into v_id;
  else
    update public.service_categories
    set name_ar=trim(p_name_ar),
        name_en=nullif(trim(coalesce(p_name_en,'')),''),
        description_ar=nullif(trim(coalesce(p_description_ar,'')),''),
        slug=p_slug,
        sort_order=p_sort_order,
        is_active=coalesce(p_is_active,false),
        parent_id=p_parent_id
    where id=p_category_id
    returning id into v_id;
  end if;

  if v_id is null then
    raise exception 'category_not_found' using errcode='P0002';
  end if;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(
    auth.uid(),
    'category.save',
    'service_category',
    v_id,
    jsonb_build_object('slug',p_slug,'active',p_is_active,'parent_id',p_parent_id)
  );

  return v_id;
end;
$function$;

create or replace function public.admin_save_category(
  p_category_id uuid,
  p_name_ar text,
  p_name_en text,
  p_description_ar text,
  p_slug text,
  p_sort_order integer,
  p_is_active boolean,
  p_parent_id uuid
)
returns uuid
language sql
set search_path to ''
as $function$
  select private.admin_save_category(
    p_category_id,p_name_ar,p_name_en,p_description_ar,p_slug,p_sort_order,p_is_active,p_parent_id
  );
$function$;

revoke all on function public.admin_save_category(uuid,text,text,text,text,integer,boolean,uuid) from public, anon;
grant execute on function public.admin_save_category(uuid,text,text,text,text,integer,boolean,uuid) to authenticated;

-- Normalize the current catalog to the four agreed top-level sections.
do $block$
declare
  v_apple uuid;
  v_rental uuid;
  v_software uuid;
  v_other uuid;
  v_other_existing uuid;
begin
  select id into strict v_apple
  from public.service_categories where slug='apple-services';

  select id into strict v_rental
  from public.service_categories where slug='tools-rental';

  select id into strict v_software
  from public.service_categories where slug='software-activations';

  select id into v_other_existing
  from public.service_categories where slug='other-services';

  if v_other_existing is null then
    insert into public.service_categories(
      name_ar,name_en,description_ar,description_en,slug,sort_order,is_active,parent_id
    )
    values(
      'باقي الخدمات',
      'Other Services',
      'الصيانة والفحوصات والشبكات وباقي الخدمات',
      'Repairs, diagnostics, network eligibility and other services',
      'other-services',
      40,
      true,
      null
    )
    returning id into v_other;
  else
    v_other := v_other_existing;
    update public.service_categories
    set name_ar='باقي الخدمات',
        name_en='Other Services',
        sort_order=40,
        is_active=true,
        parent_id=null
    where id=v_other;
  end if;

  -- Keep the existing category IDs and service links intact.
  update public.service_categories
  set parent_id=v_software
  where slug='software-boxes';

  -- Move all other former root sections under the single "Other Services" root.
  update public.service_categories
  set parent_id=v_other
  where parent_id is null
    and id not in (v_apple,v_rental,v_software,v_other);

  update public.service_categories
  set parent_id=null,sort_order=10,is_active=true
  where id=v_apple;

  update public.service_categories
  set parent_id=null,sort_order=20,is_active=true
  where id=v_rental;

  update public.service_categories
  set name_ar='تفعيل البوكسات وبرامج السوفت وير',
      name_en='Software and Box Activations',
      sort_order=30,
      is_active=true,
      parent_id=null
  where id=v_software;

  -- Do not activate the rental subcategories or their draft services.
  -- They remain hidden until reviewed and safely managed by the owner.

  if (
    select count(*) from public.service_categories
    where parent_id is null
  ) <> 4 then
    raise exception 'catalog_root_count_must_be_four';
  end if;
end;
$block$;

commit;
