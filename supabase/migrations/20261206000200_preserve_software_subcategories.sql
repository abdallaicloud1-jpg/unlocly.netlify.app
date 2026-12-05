begin;
do $block$
declare
  v_hub uuid;
  v_activations uuid;
  v_boxes uuid;
begin
  select id into strict v_activations
  from public.service_categories where slug='software-activations';

  select id into strict v_boxes
  from public.service_categories where slug='software-boxes';

  select id into v_hub
  from public.service_categories where slug='software-hub';

  if v_hub is null then
    insert into public.service_categories(
      name_ar,name_en,description_ar,description_en,slug,sort_order,is_active,parent_id
    )
    values(
      'تفعيل البوكسات وبرامج السوفت وير',
      'Software and Box Activations',
      'تفعيلات البرامج والبوكسات وخدمات الدعم المرخصة',
      'Software activations, boxes and licensed support',
      'software-hub',30,true,null
    )
    returning id into v_hub;
  else
    update public.service_categories
    set name_ar='تفعيل البوكسات وبرامج السوفت وير',
        name_en='Software and Box Activations',
        sort_order=30,is_active=true,parent_id=null
    where id=v_hub;
  end if;

  update public.service_categories
  set name_ar='تفعيلات البرامج',
      name_en='Software Activations',
      parent_id=v_hub,
      sort_order=1,
      is_active=true
  where id=v_activations;

  update public.service_categories
  set parent_id=v_hub,sort_order=2
  where id=v_boxes;

  if (select count(*) from public.service_categories where parent_id is null)<>4 then
    raise exception 'catalog_root_count_must_be_four';
  end if;

  if (select count(*) from public.service_categories where parent_id=v_hub)<>2 then
    raise exception 'software_root_must_have_two_existing_subcategories';
  end if;
end;
$block$;
commit;