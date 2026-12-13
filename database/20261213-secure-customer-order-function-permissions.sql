-- Customer order RPCs must read service records without granting
-- direct SELECT on the services table to every authenticated customer.
-- Both functions validate auth.uid(), require an active service, and use
-- an empty search_path with schema-qualified application objects.
alter function public.create_customer_order(uuid,text,text,text,text)
  security definer;

alter function public.create_customer_order_with_coupon(uuid,text,text,text,text,text)
  security definer;
