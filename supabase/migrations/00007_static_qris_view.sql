-- ============================================================
-- NusaPay Migration 00007: Static QRIS Compatibility View &
-- Clean Separation Enforcement
-- Non-destructive & idempotent (preserves all existing data).
-- ============================================================

-- Read-only view exposing static_qris with the exact standardized schema
CREATE OR REPLACE VIEW public.static_qris AS
SELECT
  id,
  merchant_id,
  store_name,
  display_name AS qris_name,
  storage_path AS image_path,
  image_url,
  CASE WHEN is_active THEN 'active' ELSE 'inactive' END AS status,
  is_active,
  is_primary,
  created_at,
  updated_at
FROM public.uploaded_qris
WHERE qris_type = 'uploaded_static';

GRANT SELECT ON public.static_qris TO authenticated, service_role;
