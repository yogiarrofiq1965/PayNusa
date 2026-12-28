-- ============================================================
-- NusaPay Migration 00006: Balance & Settlement v2,
-- Reconciliation Exceptions, Payout Attempts & Masked Accounts
-- Idempotent & non-destructive (preserves all existing data).
-- ============================================================

-- 1. Extend settlement_status enum safely (if needed)
DO $$ BEGIN ALTER TYPE public.settlement_status ADD VALUE IF NOT EXISTS 'reconciled'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TYPE public.settlement_status ADD VALUE IF NOT EXISTS 'partially_reconciled'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TYPE public.settlement_status ADD VALUE IF NOT EXISTS 'requires_review'; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Extend payout_destinations safely with masked account number & verification status
ALTER TABLE public.payout_destinations
  ADD COLUMN IF NOT EXISTS masked_account_number TEXT,
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'pending';

DO $$ BEGIN
  ALTER TABLE public.payout_destinations
    ADD CONSTRAINT payout_destinations_verification_status_check
    CHECK (verification_status IN ('pending', 'verified', 'rejected', 'requires_provider'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Backfill masked_account_number for any existing rows
UPDATE public.payout_destinations
SET masked_account_number = CASE
  WHEN LENGTH(account_number) > 4 THEN REPEAT('*', LENGTH(account_number) - 4) || RIGHT(account_number, 4)
  ELSE account_number
END
WHERE masked_account_number IS NULL;

-- 3. Double-entry ledger journal headers
CREATE TABLE IF NOT EXISTS public.ledger_journals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID REFERENCES public.merchants(id) ON DELETE CASCADE,
  reference_type TEXT NOT NULL,
  reference_id TEXT NOT NULL,
  description TEXT,
  journal_status TEXT NOT NULL DEFAULT 'posted' CHECK (journal_status IN ('posted', 'reversed', 'adjustment')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ledger_journals_merchant_id
  ON public.ledger_journals(merchant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ledger_journals_ref
  ON public.ledger_journals(reference_type, reference_id);

-- 4. Settlement reconciliation exceptions (for admin review & audit trail)
CREATE TABLE IF NOT EXISTS public.settlement_reconciliation_exceptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id UUID REFERENCES public.settlements(id) ON DELETE SET NULL,
  merchant_id UUID REFERENCES public.merchants(id) ON DELETE CASCADE,
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  provider_reference TEXT,
  expected_amount BIGINT NOT NULL DEFAULT 0,
  provider_amount BIGINT NOT NULL DEFAULT 0,
  difference_amount BIGINT NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved')),
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_recon_exceptions_status
  ON public.settlement_reconciliation_exceptions(status, created_at DESC);

-- 5. Payout attempts log (tracks every call to disbursement provider)
CREATE TABLE IF NOT EXISTS public.payout_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  withdrawal_id UUID NOT NULL REFERENCES public.withdrawals(id) ON DELETE CASCADE,
  provider_reference TEXT,
  attempt_number INTEGER NOT NULL DEFAULT 1,
  response_status TEXT NOT NULL,
  error_code TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payout_attempts_withdrawal_id
  ON public.payout_attempts(withdrawal_id, attempt_number DESC);

-- 6. Enable RLS & least-privilege grants
ALTER TABLE public.ledger_journals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_reconciliation_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payout_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ledger_journals_select_own" ON public.ledger_journals;
CREATE POLICY "ledger_journals_select_own" ON public.ledger_journals
  FOR SELECT TO authenticated
  USING (public.user_owns_merchant(merchant_id) OR public.is_admin());

DROP POLICY IF EXISTS "recon_exceptions_admin" ON public.settlement_reconciliation_exceptions;
CREATE POLICY "recon_exceptions_admin" ON public.settlement_reconciliation_exceptions
  FOR ALL TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "payout_attempts_select_own" ON public.payout_attempts;
CREATE POLICY "payout_attempts_select_own" ON public.payout_attempts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.withdrawals w
      WHERE w.id = payout_attempts.withdrawal_id
        AND (public.user_owns_merchant(w.merchant_id) OR public.is_admin())
    )
  );

GRANT SELECT ON TABLE public.ledger_journals TO authenticated;
GRANT SELECT ON TABLE public.settlement_reconciliation_exceptions TO authenticated;
GRANT SELECT ON TABLE public.payout_attempts TO authenticated;
GRANT ALL ON TABLE public.ledger_journals TO service_role;
GRANT ALL ON TABLE public.settlement_reconciliation_exceptions TO service_role;
GRANT ALL ON TABLE public.payout_attempts TO service_role;
