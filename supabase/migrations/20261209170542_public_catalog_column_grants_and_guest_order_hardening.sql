-- Public catalog requires explicit column grants; keep internal provider and cost data private.
grant select (
 id, category_id, name_ar, description_ar, price, currency,
 estimated_hours, requirements, service_type, request_form_config,
 image_path, status, archived_at
) on public.services to anon, authenticated;

drop policy if exists "public reads active services" on public.services;
create policy "public reads active services"
 on public.services for select to anon, authenticated
 using (status = 'active' and archived_at is null);

drop policy if exists "public reads active categories" on public.service_categories;
create policy "public reads active categories"
 on public.service_categories for select to anon, authenticated
 using (is_active and archived_at is null);

-- The application uses only the paid/validated guest-order signature.
-- Remove the obsolete overload that did not require contact/payment details
-- and could create an unpriced guest order.
drop function if exists public.create_guest_order(uuid,text,text,text,text);
