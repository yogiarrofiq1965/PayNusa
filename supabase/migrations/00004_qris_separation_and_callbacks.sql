-- ============================================================
-- NusaPay Migration 00004: Strict QRIS Statis / Dinamis
-- Separation & Dynamic QRIS Callback System
-- Idempotent & non-destructive (preserves all existing data).
--
-- Rollback guide (manual if ever needed):
--   DROP TABLE IF EXISTS public.qris_callback_logs;
--   DROP TABLE IF EXISTS public.dynamic_qris;
--   ALTER TABLE public.uploaded_qris DROP COLUMN IF EXISTS qris_category;
-- ============================================================

-- 1. Add explicit qris_category ('static' | 'dynamic') to uploaded_qris
ALTER TABLE public.uploaded_qris
  ADD COLUMN IF NOT EXISTS qris_category TEXT NOT NULL DEFAULT 'static';

DO $$ BEGIN
  ALTER TABLE public.uploaded_qris
    ADD CONSTRAINT uploaded_qris_category_check
    CHECK (qris_category IN ('static', 'dynamic'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Backfill existing rows safely based on qris_type
UPDATE public.uploaded_qris
SET qris_category = CASE
  WHEN qris_type = 'provider_dynamic' THEN 'dynamic'
  ELSE 'static'
END
WHERE qris_category IS DISTINCT FROM CASE
  WHEN qris_type = 'provider_dynamic' THEN 'dynamic'
  ELSE 'static'
END;

CREATE INDEX IF NOT EXISTS idx_uploaded_qris_merchant_category
  ON public.uploaded_qris(merchant_id, qris_category);

-- 2. Dedicated table for QRIS Dinamis (strictly isolated from QRIS Statis)
CREATE TABLE IF NOT EXISTS public.dynamic_qris (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  reference_id TEXT NOT NULL UNIQUE,
  external_reference TEXT,
  merchant_name TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'IDR',
  description TEXT,
  callback_url TEXT,
  callback_secret_hash TEXT,
  qris_payload TEXT,
  qris_image_url TEXT,
  provider_name TEXT NOT NULL DEFAULT 'unconfigured',
  provider_reference TEXT,
  environment public.payment_env NOT NULL DEFAULT 'sandbox',
  payment_status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (payment_status IN ('Pending', 'Processing', 'Paid', 'Failed', 'Expired', 'Cancelled')),
  callback_status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (callback_status IN ('Pending', 'Success', 'Failed', 'Retrying')),
  callback_attempts INTEGER NOT NULL DEFAULT 0,
  callback_last_sent_at TIMESTAMPTZ,
  callback_last_http_status INTEGER,
  callback_last_response TEXT,
  paid_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dynamic_qris_merchant_id
  ON public.dynamic_qris(merchant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dynamic_qris_payment_status
  ON public.dynamic_qris(payment_status);
CREATE INDEX IF NOT EXISTS idx_dynamic_qris_callback_status
  ON public.dynamic_qris(callback_status);
CREATE INDEX IF NOT EXISTS idx_dynamic_qris_provider_ref
  ON public.dynamic_qris(provider_reference);

DROP TRIGGER IF EXISTS trg_dynamic_qris_updated_at ON public.dynamic_qris;
CREATE TRIGGER trg_dynamic_qris_updated_at
  BEFORE UPDATE ON public.dynamic_qris
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Dedicated callback delivery log table for Dynamic QRIS debugging & idempotency
CREATE TABLE IF NOT EXISTS public.qris_callback_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dynamic_qris_id UUID NOT NULL REFERENCES public.dynamic_qris(id) ON DELETE CASCADE,
  merchant_id UUID NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  callback_url TEXT NOT NULL,
  event_type TEXT NOT NULL,
  request_payload JSONB NOT NULL,
  signature TEXT NOT NULL,
  http_status INTEGER,
  response_body TEXT,
  attempt_number INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK (status IN ('Pending', 'Success', 'Failed', 'Retrying')),
  next_retry_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(dynamic_qris_id, idempotency_key, attempt_number)
);

CREATE INDEX IF NOT EXISTS idx_qris_callback_logs_qris_id
  ON public.qris_callback_logs(dynamic_qris_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_qris_callback_logs_merchant_id
  ON public.qris_callback_logs(merchant_id, sent_at DESC);

-- 4. Row Level Security (RLS)
ALTER TABLE public.dynamic_qris ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qris_callback_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dynamic_qris_select_own" ON public.dynamic_qris;
CREATE POLICY "dynamic_qris_select_own" ON public.dynamic_qris
  FOR SELECT USING (public.user_owns_merchant(merchant_id) OR public.is_admin());

DROP POLICY IF EXISTS "dynamic_qris_delete_own" ON public.dynamic_qris;
CREATE POLICY "dynamic_qris_delete_own" ON public.dynamic_qris
  FOR DELETE USING (public.user_owns_merchant(merchant_id) OR public.is_admin());

DROP POLICY IF EXISTS "qris_callback_logs_select_own" ON public.qris_callback_logs;
CREATE POLICY "qris_callback_logs_select_own" ON public.qris_callback_logs
  FOR SELECT USING (public.user_owns_merchant(merchant_id) OR public.is_admin());
