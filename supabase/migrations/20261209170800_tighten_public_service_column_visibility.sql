-- Remove older broad column grants left by earlier catalog experiments.
revoke select (
 name_en, slug, description_en, created_at, updated_at,
 provider_id, archived_previous_status, archived_by_category_action,
 cost_price
) on public.services from anon, authenticated;

grant select (
 id, category_id, name_ar, description_ar, price, currency,
 estimated_hours, requirements, service_type, request_form_config,
 image_path, status, archived_at
) on public.services to anon, authenticated;
