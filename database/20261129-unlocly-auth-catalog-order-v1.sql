-- Unlocly auth, lawful service catalog seed, and customer order RPC
-- Applied to Supabase project: ezhfzllmmahcuyyysgzh

create or replace function public.handle_unlocly_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, phone, preferred_language)
  values (
    new.id,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), ''),
    nullif(trim(coalesce(new.phone, new.raw_user_meta_data ->> 'phone', '')), ''),
    'ar'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_unlocly_new_user() from public, anon, authenticated;
drop trigger if exists on_unlocly_auth_user_created on auth.users;
create trigger on_unlocly_auth_user_created
after insert on auth.users
for each row execute function public.handle_unlocly_new_user();

insert into public.service_categories (name_ar, name_en, slug, description_ar, sort_order, is_active)
values
  ('فحص وتشخيص أجهزة Apple', 'Apple Diagnostics', 'apple-diagnostics', 'فحص حالة الجهاز وتحديد الأعطال ومراجعة التقارير الفنية', 1, true),
  ('الصيانة والإصلاح', 'Repair Services', 'repairs', 'خدمات صيانة وإصلاح أعطال الأجهزة وقطع الغيار', 2, true),
  ('استعادة الحساب الرسمية', 'Official Account Recovery', 'account-recovery', 'مساعدة إرشادية في استعادة الحسابات عبر القنوات الرسمية وإثبات الملكية', 3, true),
  ('فحص أهلية الشبكات', 'Network Eligibility', 'network-eligibility', 'التحقق من أهلية الجهاز لفتح الشبكة عبر شركة الاتصالات الرسمية', 4, true),
  ('دعم السوفت وير', 'Software Support', 'software-support', 'تحديث واستعادة النظام وحل أعطال البرامج بطرق معتمدة', 5, true),
  ('دعم الفنيين', 'Technician Support', 'technician-support', 'استشارات فنية وتشخيص عن بُعد للفنيين ومراكز الصيانة', 6, true)
on conflict (slug) do nothing;

insert into public.services (category_id, name_ar, name_en, slug, description_ar, price, currency, service_type, status, requirements)
select c.id, v.name_ar, v.name_en, v.slug, v.description_ar, null, 'EGP', v.service_type, 'active', v.requirements::jsonb
from (values
  ('apple-diagnostics','فحص شامل لجهاز iPhone','iPhone Full Diagnostics','iphone-full-diagnostics','فحص تقارير الجهاز وتحديد الأعطال الظاهرة','diagnostics','["موديل الجهاز","وصف المشكلة"]'),
  ('apple-diagnostics','فحص جهاز iPad','iPad Diagnostics','ipad-diagnostics','تشخيص أعطال الجهاز ومراجعة حالته الفنية','diagnostics','["موديل الجهاز","وصف المشكلة"]'),
  ('repairs','تشخيص أعطال الشحن والطاقة','Charging & Power Diagnosis','charging-power-diagnosis','تحديد سبب مشاكل الشحن والطاقة قبل الإصلاح','repair','["موديل الجهاز","وصف العطل"]'),
  ('repairs','تشخيص أعطال الشاشة واللمس','Display & Touch Diagnosis','display-touch-diagnosis','فحص أعطال الشاشة واللمس وتحديد متطلبات الإصلاح','repair','["موديل الجهاز","وصف العطل"]'),
  ('account-recovery','إرشاد استعادة Apple Account رسميًا','Official Apple Account Recovery Guidance','apple-account-recovery-guidance','مساعدة في اتباع خطوات الاستعادة الرسمية وإثبات الملكية؛ لا تشمل تجاوز أقفال الحماية','account_recovery','["إثبات الملكية عند طلبه","البريد المرتبط بالحساب"]'),
  ('network-eligibility','التحقق من أهلية فتح الشبكة','Carrier Unlock Eligibility Check','carrier-unlock-eligibility','التحقق من شروط وأهلية فتح الشبكة لدى شركة الاتصالات الأصلية','network_eligibility','["موديل الجهاز","شركة الاتصالات الأصلية","آخر 4 أرقام من IMEI عند الحاجة"]'),
  ('software-support','استعادة وتحديث نظام iOS','iOS Restore & Update Support','ios-restore-update','دعم التحديث والاستعادة الرسمية للنظام مع التنبيه إلى النسخ الاحتياطي','software_support','["موديل الجهاز","إصدار النظام","وصف المشكلة"]'),
  ('technician-support','استشارة فنية عن بُعد','Remote Technician Consultation','remote-technician-consultation','مراجعة أعراض الأعطال وتقديم إرشادات تشخيص وصيانة آمنة','consultation','["موديل الجهاز","تفاصيل العطل"]')
) as v(category_slug,name_ar,name_en,slug,description_ar,service_type,requirements)
join public.service_categories c on c.slug = v.category_slug
on conflict (slug) do nothing;

create or replace function public.create_customer_order(
  p_service_id uuid,
  p_device_brand text,
  p_device_model text,
  p_identifier_last4 text default null,
  p_customer_notes text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_service public.services%rowtype;
  v_order_id uuid;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  select * into v_service
  from public.services
  where id = p_service_id and status = 'active';

  if not found then
    raise exception 'service_unavailable' using errcode = 'P0002';
  end if;

  if nullif(trim(coalesce(p_device_model, '')), '') is null
     or length(p_device_model) > 100 then
    raise exception 'invalid_device_model' using errcode = '22023';
  end if;

  if p_device_brand is not null and length(p_device_brand) > 60 then
    raise exception 'invalid_device_brand' using errcode = '22023';
  end if;

  if p_identifier_last4 is not null and p_identifier_last4 !~ '^[0-9]{4}$' then
    raise exception 'identifier_must_be_last_four_digits' using errcode = '22023';
  end if;

  if p_customer_notes is not null and length(p_customer_notes) > 2000 then
    raise exception 'notes_too_long' using errcode = '22023';
  end if;

  insert into public.orders (
    customer_id, service_id, service_name_snapshot,
    device_brand, device_model, device_identifier_last4,
    customer_notes, status, quoted_amount, currency
  )
  values (
    v_user_id, v_service.id, v_service.name_ar,
    nullif(trim(coalesce(p_device_brand, '')), ''),
    trim(p_device_model), p_identifier_last4,
    nullif(trim(coalesce(p_customer_notes, '')), ''),
    'pending', null, v_service.currency
  )
  returning id into v_order_id;

  return v_order_id;
end;
$$;

revoke all on function public.create_customer_order(uuid,text,text,text,text) from public, anon;
grant execute on function public.create_customer_order(uuid,text,text,text,text) to authenticated;
