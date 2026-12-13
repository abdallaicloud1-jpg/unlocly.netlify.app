-- Production hardening: require the uploaded deposit proof before creating a deposit request.
create or replace function private.create_deposit_request(p_amount numeric,p_currency text,p_payment_method text,p_proof_path text)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'authentication_required' using errcode='28000'; end if;
 if p_amount is null or p_amount<=0 or p_amount>1000000 then raise exception 'invalid_amount' using errcode='22023'; end if;
 if p_currency not in ('EGP','USD','EUR','USDT') then raise exception 'invalid_currency' using errcode='22023'; end if;
 if not exists(select 1 from public.payment_methods pm where pm.name=p_payment_method and pm.currency=p_currency and pm.is_enabled) then
   raise exception 'payment_method_unavailable' using errcode='22023';
 end if;
 if p_proof_path is null or split_part(p_proof_path,'/',1)<>auth.uid()::text then
   raise exception 'invalid_proof_path' using errcode='22023';
 end if;
 if not exists(select 1 from storage.objects so where so.bucket_id='deposit-proofs' and so.name=p_proof_path) then
   raise exception 'proof_not_uploaded' using errcode='22023';
 end if;
 insert into public.deposit_requests(customer_id,amount,currency,payment_method,proof_path,status)
 values(auth.uid(),p_amount,p_currency,p_payment_method,p_proof_path,'pending')
 returning id into v_id;
 return v_id;
end;
$function$;

-- Browser roles only read their own payment submissions; all writes go through guarded RPCs.
revoke insert,update,delete on table public.manual_payment_submissions from anon,authenticated;

-- Serialize review on the locked payment row and credit the order's customer, not an arbitrary
-- profile sharing the payer phone. Guest phone matching is accepted only when unique.
do $migration$
declare
 v_definition text;
 v_old text := 'select p.id into v_customer from public.profiles p where private.normalize_egypt_phone(p.phone)=m.payer_phone_normalized order by p.created_at asc limit 1;';
 v_new text := 'if m.customer_id is not null then
  v_customer:=m.customer_id;
 else
  select case when count(*)=1 then (array_agg(p.id))[1] else null end into v_customer
  from public.profiles p where private.normalize_egypt_phone(p.phone)=m.payer_phone_normalized;
 end if;';
begin
 select pg_get_functiondef('public.admin_review_manual_payment(uuid,text,numeric,text)'::regprocedure) into v_definition;
 if position(v_old in v_definition)=0 then
   raise exception 'Expected payment review customer matching block not found; migration stopped safely';
 end if;
 v_definition:=replace(v_definition,v_old,v_new);
 v_definition:=replace(v_definition,
   'if p_received_amount is null or p_received_amount<=0 then raise exception ''invalid_received_amount'';',
   'if p_received_amount is null or p_received_amount<=0 or p_received_amount>1000000 then raise exception ''invalid_received_amount'';');
 execute v_definition;
end;
$migration$;
