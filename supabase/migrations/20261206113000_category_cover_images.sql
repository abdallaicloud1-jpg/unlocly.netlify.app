-- Store optional cover images for root and nested catalog categories.
alter table public.service_categories
  add column if not exists image_path text;

create or replace function private.admin_set_category_image(p_category_id uuid,p_image_path text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
 if not private.has_staff_permission('catalog.manage') then
  raise exception 'permission_denied' using errcode='42501';
 end if;
 if p_image_path is not null and (length(p_image_path)>500 or split_part(p_image_path,'/',1)<>p_category_id::text) then
  raise exception 'invalid_image_path' using errcode='22023';
 end if;
 update public.service_categories set image_path=p_image_path where id=p_category_id;
 if not found then raise exception 'category_not_found' using errcode='P0002'; end if;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id)
 values(auth.uid(),'category.image.update','service_category',p_category_id);
 return true;
end;
$$;

create or replace function public.admin_set_category_image(p_category_id uuid,p_image_path text)
returns boolean language sql set search_path = ''
as $$ select private.admin_set_category_image(p_category_id,p_image_path); $$;

revoke all on function private.admin_set_category_image(uuid,text) from public, anon, authenticated;
revoke all on function public.admin_set_category_image(uuid,text) from public, anon;
grant execute on function public.admin_set_category_image(uuid,text) to authenticated;
