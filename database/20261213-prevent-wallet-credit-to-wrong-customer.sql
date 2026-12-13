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
