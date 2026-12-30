-- ============================================================================
-- Migration 0004: Thu hồi quyền EXECUTE mặc định từ anon & authenticated
-- Supabase default privileges tự động cấp EXECUTE cho anon/authenticated trên
-- hàm mới trong schema public, nên cần REVOKE tường minh theo từng vai trò.
-- ============================================================================

-- 1. Hàm chỉ dùng bởi trigger / hệ thống -> thu hồi khỏi public, anon, authenticated
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.guard_profiles_update() from public, anon, authenticated;
revoke all on function public.guard_invoices_update() from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;

-- 2. Hàm chỉ dành cho service_role (thanh toán & nhận diện thiết bị)
revoke all on function public.activate_order(bigint) from public, anon, authenticated;
grant execute on function public.activate_order(bigint) to service_role;

revoke all on function public.register_device(uuid, text, text) from public, anon, authenticated;
grant execute on function public.register_device(uuid, text, text) to service_role;

-- 3. Hàm dành cho người dùng đã đăng nhập (authenticated) -> thu hồi khỏi public, anon
revoke all on function public.is_pro() from public, anon;
grant execute on function public.is_pro() to authenticated, service_role;

revoke all on function public.create_invoices(jsonb) from public, anon;
grant execute on function public.create_invoices(jsonb) to authenticated;

revoke all on function public.save_reconciliation(date, text, text, text, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_reconciliation(date, text, text, text, jsonb, jsonb, jsonb) to authenticated;

-- 4. Hàm chuẩn hoá & băm nội bộ -> thu hồi khỏi public, anon
revoke all on function public.normalize_invoice_no(text) from public, anon;
grant execute on function public.normalize_invoice_no(text) to authenticated, service_role;

revoke all on function public.compute_invoice_claim_hash(text, text, text) from public, anon;
grant execute on function public.compute_invoice_claim_hash(text, text, text) to authenticated, service_role;
