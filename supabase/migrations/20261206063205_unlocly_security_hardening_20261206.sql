-- Unlocly security hardening
-- The guest/payment tables are intentionally server-only. No direct client policies
-- are created because the frontend must use the controlled RPC/backend paths.
-- private.staff_members is private and is queried through SECURITY DEFINER helpers.

ALTER TABLE private.staff_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.staff_members FROM PUBLIC, anon, authenticated;

ALTER TABLE public.guest_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.guest_orders FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.payment_attempts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.payment_webhook_events FROM PUBLIC, anon, authenticated;

-- Admin queue: signed-in callers only; function body still enforces admin authorization.
REVOKE ALL ON FUNCTION public.admin_list_guest_orders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_guest_orders() TO authenticated, service_role;

-- Guest checkout RPCs: anonymous visitors and trusted backend only.
REVOKE ALL ON FUNCTION public.create_guest_order(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_guest_order(uuid, text, text, text, text) TO anon, service_role;

REVOKE ALL ON FUNCTION public.create_guest_order(uuid, text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_guest_order(uuid, text, text, text, text, text, text) TO anon, service_role;

-- Order status lookup is protected by a high-entropy tracking token.
REVOKE ALL ON FUNCTION public.get_guest_order_status(bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_guest_order_status(bigint, text) TO anon, authenticated, service_role;
