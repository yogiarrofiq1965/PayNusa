-- ============================================================
-- NusaPay Migration 00005: Fix Table GRANT Permissions &
-- "permission denied for table uploaded_qris" (ERROR 42501)
-- Idempotent: aman dijalankan ulang di Supabase SQL Editor.
-- ============================================================

-- 1. Schema usage grants
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role, supabase_auth_admin;

-- 2. Service role gets full access (used ONLY in trusted server API/webhook/cron)
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- 3. Least-privilege table grants for authenticated users (RLS still enforces ownership!)
GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, UPDATE ON TABLE public.merchants TO authenticated;
GRANT SELECT, UPDATE ON TABLE public.merchant_settings TO authenticated;
GRANT SELECT, UPDATE ON TABLE public.payment_methods TO authenticated;

-- QRIS Statis (explicitly fixes: permission denied for table uploaded_qris)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.uploaded_qris TO authenticated;

-- QRIS Dinamis & Callback Logs (if migration 00004 already ran)
DO $$ BEGIN
  GRANT SELECT, DELETE ON TABLE public.dynamic_qris TO authenticated;
EXCEPTION WHEN undefined_table THEN NULL;
END $$;
DO $$ BEGIN
  GRANT SELECT ON TABLE public.qris_callback_logs TO authenticated;
EXCEPTION WHEN undefined_table THEN NULL;
END $$;

-- Merchant read-only financial & system tables
GRANT SELECT ON TABLE public.transactions TO authenticated;
GRANT SELECT ON TABLE public.payment_sessions TO authenticated;
GRANT SELECT ON TABLE public.balances TO authenticated;
GRANT SELECT ON TABLE public.ledger_accounts TO authenticated;
GRANT SELECT ON TABLE public.ledger_entries TO authenticated;
GRANT SELECT ON TABLE public.settlements TO authenticated;
GRANT SELECT ON TABLE public.settlement_items TO authenticated;
GRANT SELECT ON TABLE public.withdrawals TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.payout_destinations TO authenticated;
GRANT SELECT ON TABLE public.api_keys TO authenticated;
GRANT SELECT ON TABLE public.webhook_endpoints TO authenticated;
GRANT SELECT ON TABLE public.webhook_deliveries TO authenticated;
GRANT SELECT ON TABLE public.audit_logs TO authenticated;
GRANT SELECT ON TABLE public.api_request_logs TO authenticated;
GRANT SELECT ON TABLE public.platform_config TO authenticated;

-- Notifications & support tickets
GRANT SELECT, UPDATE ON TABLE public.notifications TO authenticated;
GRANT SELECT, INSERT ON TABLE public.support_tickets TO authenticated;

-- Ensure supabase_auth_admin has access for signup trigger
GRANT ALL ON TABLE public.profiles TO supabase_auth_admin;
GRANT ALL ON TABLE public.merchants TO supabase_auth_admin;
GRANT ALL ON TABLE public.merchant_settings TO supabase_auth_admin;
GRANT ALL ON TABLE public.balances TO supabase_auth_admin;
GRANT ALL ON TABLE public.payment_methods TO supabase_auth_admin;
GRANT ALL ON TABLE public.ledger_accounts TO supabase_auth_admin;

-- 4. Helper functions execution grants
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.user_owns_merchant(UUID) TO anon, authenticated, service_role;

-- 5. Re-ensure uploaded_qris RLS policies allow merchants to manage ONLY their own rows
ALTER TABLE public.uploaded_qris ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "uploaded_qris_select" ON public.uploaded_qris;
CREATE POLICY "uploaded_qris_select" ON public.uploaded_qris
  FOR SELECT TO authenticated
  USING (public.user_owns_merchant(merchant_id) OR public.is_admin());

DROP POLICY IF EXISTS "uploaded_qris_insert" ON public.uploaded_qris;
CREATE POLICY "uploaded_qris_insert" ON public.uploaded_qris
  FOR INSERT TO authenticated
  WITH CHECK (public.user_owns_merchant(merchant_id));

DROP POLICY IF EXISTS "uploaded_qris_update" ON public.uploaded_qris;
CREATE POLICY "uploaded_qris_update" ON public.uploaded_qris
  FOR UPDATE TO authenticated
  USING (public.user_owns_merchant(merchant_id) OR public.is_admin())
  WITH CHECK (public.user_owns_merchant(merchant_id) OR public.is_admin());

DROP POLICY IF EXISTS "uploaded_qris_delete" ON public.uploaded_qris;
CREATE POLICY "uploaded_qris_delete" ON public.uploaded_qris
  FOR DELETE TO authenticated
  USING (public.user_owns_merchant(merchant_id) OR public.is_admin());

-- 6. Storage bucket qris-images policies
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('qris-images', 'qris-images', TRUE, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "qris_images_public_read" ON storage.objects;
CREATE POLICY "qris_images_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'qris-images');

DROP POLICY IF EXISTS "qris_images_auth_upload" ON storage.objects;
CREATE POLICY "qris_images_auth_upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'qris-images' AND (storage.foldername(name))[1] = auth.uid()::TEXT);

DROP POLICY IF EXISTS "qris_images_auth_update" ON storage.objects;
CREATE POLICY "qris_images_auth_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'qris-images' AND (storage.foldername(name))[1] = auth.uid()::TEXT);

DROP POLICY IF EXISTS "qris_images_auth_delete" ON storage.objects;
CREATE POLICY "qris_images_auth_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'qris-images' AND (storage.foldername(name))[1] = auth.uid()::TEXT);
