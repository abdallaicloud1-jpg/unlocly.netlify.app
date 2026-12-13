-- Trigger-only function: callers must not invoke it directly through the exposed RPC schema.
revoke execute on function public.award_loyalty_points_on_completion() from public, anon, authenticated;
