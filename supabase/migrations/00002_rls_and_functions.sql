-- ============================================================
-- PayNusa Payment Gateway - Migration 00002: RLS, Triggers,
-- Storage Buckets, and Atomic Ledger RPC Functions
-- Idempotent: aman dijalankan ulang di Supabase SQL Editor.
-- ============================================================

-- Helper functions
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'::public.user_role
  );
$$;

CREATE OR REPLACE FUNCTION public.user_owns_merchant(m_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.merchants
    WHERE id = m_id AND user_id = auth.uid()
  );
$$;

-- System ledger accounts (idempotent)
INSERT INTO ledger_accounts (merchant_id, account_code, account_name, account_type, is_system)
VALUES
  (NULL, 'SYS_PROVIDER_CLEARING', 'Provider Clearing Account', 'provider_clearing', TRUE),
  (NULL, 'SYS_PROVIDER_DISBURSEMENT', 'Provider Disbursement Clearing', 'provider_disbursement', TRUE),
  (NULL, 'SYS_PLATFORM_REV_SETTLEMENT', 'Platform Revenue - Settlement Fee (1.5%)', 'platform_revenue_settlement', TRUE),
  (NULL, 'SYS_PLATFORM_REV_WITHDRAWAL', 'Platform Revenue - Withdrawal Fee (Rp1.500)', 'platform_revenue_withdrawal', TRUE),
  (NULL, 'SYS_PROVIDER_FEE_EXPENSE', 'Provider Fee Expense', 'provider_fee_expense', TRUE)
ON CONFLICT (account_code) DO NOTHING;

-- Provision default merchant, settings, balance, ledger accounts on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_catalog
AS $$
DECLARE
  v_merchant_id UUID;
  v_code TEXT;
  v_full_name TEXT;
  v_email TEXT;
BEGIN
  v_email := COALESCE(NULLIF(TRIM(NEW.email), ''), NEW.id::TEXT || '@no-email.local');
  v_full_name := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), split_part(v_email, '@', 1));
  v_code := 'PN-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 8));

  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (NEW.id, v_full_name, v_email, 'user'::public.user_role)
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        email = EXCLUDED.email,
        updated_at = NOW();

  SELECT id INTO v_merchant_id FROM public.merchants WHERE user_id = NEW.id ORDER BY created_at ASC LIMIT 1;

  IF v_merchant_id IS NULL THEN
    INSERT INTO public.merchants (user_id, merchant_code, business_name, business_email, status, environment)
    VALUES (NEW.id, v_code, v_full_name || ' Store', v_email, 'pending_verification'::public.merchant_status, 'sandbox'::public.payment_env)
    RETURNING id INTO v_merchant_id;

    INSERT INTO public.merchant_settings (merchant_id, settlement_schedule, auto_settlement_enabled)
    VALUES (v_merchant_id, 'daily'::public.settlement_schedule, TRUE)
    ON CONFLICT (merchant_id) DO NOTHING;

    INSERT INTO public.balances (merchant_id, currency, pending_balance, available_balance, settlement_balance, withdrawable_balance, held_balance)
    VALUES (v_merchant_id, 'IDR', 0, 0, 0, 0, 0)
    ON CONFLICT (merchant_id) DO NOTHING;

    INSERT INTO public.payment_methods (merchant_id, code, name, category, provider_name, is_enabled, supports_dynamic_qris, supports_auto_webhook)
    VALUES
      (v_merchant_id, 'QRIS', 'QRIS (Dinamis / Statis)', 'qris', 'unconfigured', TRUE, FALSE, FALSE),
      (v_merchant_id, 'PAYMENT_LINK', 'Payment Link', 'link', 'unconfigured', FALSE, FALSE, FALSE)
    ON CONFLICT (merchant_id, code) DO NOTHING;

    INSERT INTO public.ledger_accounts (merchant_id, account_code, account_name, account_type, is_system)
    VALUES
      (v_merchant_id, 'MRC_' || v_code || '_PENDING', v_full_name || ' Pending Balance', 'merchant_pending'::public.ledger_account_type, FALSE),
      (v_merchant_id, 'MRC_' || v_code || '_AVAILABLE', v_full_name || ' Available Balance', 'merchant_available'::public.ledger_account_type, FALSE),
      (v_merchant_id, 'MRC_' || v_code || '_SETTLEMENT', v_full_name || ' Settlement Balance', 'merchant_settlement'::public.ledger_account_type, FALSE),
      (v_merchant_id, 'MRC_' || v_code || '_HOLD', v_full_name || ' Withdrawal Hold', 'merchant_hold'::public.ledger_account_type, FALSE)
    ON CONFLICT (account_code) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- ATOMIC FINANCIAL RPC FUNCTIONS (service_role ONLY)
-- ============================================================

-- 1. Record payment PAID (idempotent double-entry ledger)
CREATE OR REPLACE FUNCTION record_payment_paid(
  p_transaction_id UUID,
  p_provider_name TEXT,
  p_provider_reference TEXT,
  p_provider_fee BIGINT DEFAULT 0,
  p_event_id TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_tx transactions%ROWTYPE;
  v_pending_acct UUID;
  v_clearing_acct UUID;
  v_fee_acct UUID;
  v_journal UUID := gen_random_uuid();
  v_net_credit BIGINT;
BEGIN
  SELECT * INTO v_tx FROM transactions WHERE id = p_transaction_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'TRANSACTION_NOT_FOUND');
  END IF;

  IF v_tx.status = 'PAID' THEN
    RETURN jsonb_build_object('ok', TRUE, 'idempotent', TRUE, 'transaction_id', v_tx.id);
  END IF;

  IF v_tx.status NOT IN ('PENDING', 'EXPIRED') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'INVALID_STATUS_TRANSITION');
  END IF;

  v_net_credit := v_tx.amount - GREATEST(COALESCE(p_provider_fee, 0), 0);

  UPDATE transactions
  SET status = 'PAID',
      provider_name = p_provider_name,
      provider_reference = COALESCE(p_provider_reference, provider_reference),
      provider_fee = GREATEST(COALESCE(p_provider_fee, 0), 0),
      net_amount = v_net_credit,
      paid_at = NOW()
  WHERE id = v_tx.id;

  SELECT id INTO v_clearing_acct FROM ledger_accounts WHERE account_code = 'SYS_PROVIDER_CLEARING';
  SELECT id INTO v_fee_acct FROM ledger_accounts WHERE account_code = 'SYS_PROVIDER_FEE_EXPENSE';
  SELECT id INTO v_pending_acct FROM ledger_accounts WHERE merchant_id = v_tx.merchant_id AND account_type = 'merchant_pending' LIMIT 1;

  INSERT INTO ledger_entries (transaction_id, reference_id, journal_group_id, user_id, merchant_id, account_id, debit, credit, amount, transaction_type, description)
  VALUES
    (v_tx.id, v_tx.reference_id, v_journal, v_tx.user_id, v_tx.merchant_id, v_clearing_acct, v_tx.amount, 0, v_tx.amount, 'PAYMENT_PAID', 'Verified provider payment clearing'),
    (v_tx.id, v_tx.reference_id, v_journal, v_tx.user_id, v_tx.merchant_id, v_pending_acct, 0, v_net_credit, v_net_credit, 'PAYMENT_PAID', 'Merchant pending credit');

  IF COALESCE(p_provider_fee, 0) > 0 THEN
    INSERT INTO ledger_entries (transaction_id, reference_id, journal_group_id, user_id, merchant_id, account_id, debit, credit, amount, transaction_type, description)
    VALUES (v_tx.id, v_tx.reference_id, v_journal, v_tx.user_id, v_tx.merchant_id, v_fee_acct, 0, p_provider_fee, p_provider_fee, 'PROVIDER_FEE', 'Provider transaction fee');
  END IF;

  UPDATE balances
  SET pending_balance = pending_balance + v_net_credit,
      updated_at = NOW()
  WHERE merchant_id = v_tx.merchant_id;

  INSERT INTO notifications (user_id, merchant_id, title, message, category, action_url)
  VALUES (v_tx.user_id, v_tx.merchant_id, 'Pembayaran Diterima', 'Transaksi ' || v_tx.reference_id || ' sebesar Rp' || v_tx.amount || ' telah PAID.', 'payment', '/dashboard/transactions');

  RETURN jsonb_build_object('ok', TRUE, 'idempotent', FALSE, 'transaction_id', v_tx.id, 'net_credit', v_net_credit);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Atomic withdrawal hold (before calling disbursement provider)
CREATE OR REPLACE FUNCTION request_withdrawal_hold(
  p_merchant_id UUID,
  p_user_id UUID,
  p_reference_id TEXT,
  p_idempotency_key TEXT,
  p_method_type payout_method_type,
  p_channel_code TEXT,
  p_channel_name TEXT,
  p_account_number TEXT,
  p_account_holder_name TEXT,
  p_amount BIGINT,
  p_fee_amount BIGINT,
  p_payout_timing TEXT,
  p_scheduled_for TIMESTAMPTZ,
  p_provider_name TEXT,
  p_environment payment_env
)
RETURNS JSONB AS $$
DECLARE
  v_balance balances%ROWTYPE;
  v_total BIGINT := p_amount + p_fee_amount;
  v_wd_id UUID;
  v_avail_acct UUID;
  v_hold_acct UUID;
  v_journal UUID := gen_random_uuid();
BEGIN
  IF p_idempotency_key IS NOT NULL THEN
    SELECT id INTO v_wd_id FROM withdrawals WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN jsonb_build_object('ok', TRUE, 'idempotent', TRUE, 'withdrawal_id', v_wd_id);
    END IF;
  END IF;

  SELECT * INTO v_balance FROM balances WHERE merchant_id = p_merchant_id FOR UPDATE;
  IF NOT FOUND OR v_balance.withdrawable_balance < v_total THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'INSUFFICIENT_BALANCE');
  END IF;

  INSERT INTO withdrawals (
    merchant_id, user_id, reference_id, idempotency_key,
    method_type, channel_code, channel_name, account_number, account_holder_name,
    amount, fee_amount, total_debited, payout_timing, scheduled_for,
    provider_name, environment, status
  )
  VALUES (
    p_merchant_id, p_user_id, p_reference_id, p_idempotency_key,
    p_method_type, p_channel_code, p_channel_name, p_account_number, p_account_holder_name,
    p_amount, p_fee_amount, v_total, p_payout_timing, p_scheduled_for,
    p_provider_name, p_environment, 'PENDING'
  )
  RETURNING id INTO v_wd_id;

  SELECT id INTO v_avail_acct FROM ledger_accounts WHERE merchant_id = p_merchant_id AND account_type = 'merchant_available' LIMIT 1;
  SELECT id INTO v_hold_acct FROM ledger_accounts WHERE merchant_id = p_merchant_id AND account_type = 'merchant_hold' LIMIT 1;

  INSERT INTO ledger_entries (transaction_id, reference_id, journal_group_id, user_id, merchant_id, account_id, debit, credit, amount, transaction_type, description)
  VALUES
    (v_wd_id, p_reference_id, v_journal, p_user_id, p_merchant_id, v_avail_acct, v_total, 0, v_total, 'WITHDRAWAL_HOLD', 'Hold funds for withdrawal'),
    (v_wd_id, p_reference_id, v_journal, p_user_id, p_merchant_id, v_hold_acct, 0, v_total, v_total, 'WITHDRAWAL_HOLD', 'Reserved withdrawal hold');

  UPDATE balances
  SET available_balance = available_balance - v_total,
      withdrawable_balance = withdrawable_balance - v_total,
      held_balance = held_balance + v_total,
      updated_at = NOW()
  WHERE merchant_id = p_merchant_id;

  RETURN jsonb_build_object('ok', TRUE, 'idempotent', FALSE, 'withdrawal_id', v_wd_id, 'total_debited', v_total);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Finalize withdrawal SUCCESS (after verified provider webhook)
CREATE OR REPLACE FUNCTION finalize_withdrawal_success(
  p_withdrawal_id UUID,
  p_provider_reference TEXT
)
RETURNS JSONB AS $$
DECLARE
  v_wd withdrawals%ROWTYPE;
  v_hold_acct UUID;
  v_disb_acct UUID;
  v_rev_acct UUID;
  v_journal UUID := gen_random_uuid();
BEGIN
  SELECT * INTO v_wd FROM withdrawals WHERE id = p_withdrawal_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'WITHDRAWAL_NOT_FOUND');
  END IF;
  IF v_wd.status = 'SUCCESS' THEN
    RETURN jsonb_build_object('ok', TRUE, 'idempotent', TRUE);
  END IF;
  IF v_wd.status NOT IN ('PENDING', 'PROCESSING') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'INVALID_STATUS');
  END IF;

  UPDATE withdrawals
  SET status = 'SUCCESS',
      provider_reference = COALESCE(p_provider_reference, provider_reference),
      completed_at = NOW()
  WHERE id = v_wd.id;

  SELECT id INTO v_hold_acct FROM ledger_accounts WHERE merchant_id = v_wd.merchant_id AND account_type = 'merchant_hold' LIMIT 1;
  SELECT id INTO v_disb_acct FROM ledger_accounts WHERE account_code = 'SYS_PROVIDER_DISBURSEMENT';
  SELECT id INTO v_rev_acct FROM ledger_accounts WHERE account_code = 'SYS_PLATFORM_REV_WITHDRAWAL';

  INSERT INTO ledger_entries (transaction_id, reference_id, journal_group_id, user_id, merchant_id, account_id, debit, credit, amount, transaction_type, description)
  VALUES
    (v_wd.id, v_wd.reference_id, v_journal, v_wd.user_id, v_wd.merchant_id, v_hold_acct, v_wd.total_debited, 0, v_wd.total_debited, 'WITHDRAWAL_SUCCESS', 'Release hold on confirmed disbursement'),
    (v_wd.id, v_wd.reference_id, v_journal, v_wd.user_id, v_wd.merchant_id, v_disb_acct, 0, v_wd.amount, v_wd.amount, 'WITHDRAWAL_SUCCESS', 'Disbursement sent to merchant destination'),
    (v_wd.id, v_wd.reference_id, v_journal, v_wd.user_id, v_wd.merchant_id, v_rev_acct, 0, v_wd.fee_amount, v_wd.fee_amount, 'PLATFORM_WITHDRAWAL_FEE', 'Platform withdrawal fee Rp1.500');

  UPDATE balances
  SET held_balance = GREATEST(held_balance - v_wd.total_debited, 0),
      updated_at = NOW()
  WHERE merchant_id = v_wd.merchant_id;

  INSERT INTO platform_fees (merchant_id, source_type, source_id, reference_id, gross_amount, platform_fee_amount, provider_fee_amount, net_platform_revenue)
  VALUES (v_wd.merchant_id, 'withdrawal', v_wd.id, v_wd.reference_id, v_wd.amount, v_wd.fee_amount, 0, v_wd.fee_amount)
  ON CONFLICT (source_type, source_id) DO NOTHING;

  INSERT INTO notifications (user_id, merchant_id, title, message, category, action_url)
  VALUES (v_wd.user_id, v_wd.merchant_id, 'Pencairan Berhasil', 'Pencairan ' || v_wd.reference_id || ' sebesar Rp' || v_wd.amount || ' telah berhasil.', 'withdrawal', '/dashboard/withdrawals');

  RETURN jsonb_build_object('ok', TRUE, 'idempotent', FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 4. Finalize withdrawal FAILED (release hold back to withdrawable)
CREATE OR REPLACE FUNCTION finalize_withdrawal_failed(
  p_withdrawal_id UUID,
  p_reason TEXT
)
RETURNS JSONB AS $$
DECLARE
  v_wd withdrawals%ROWTYPE;
  v_hold_acct UUID;
  v_avail_acct UUID;
  v_journal UUID := gen_random_uuid();
BEGIN
  SELECT * INTO v_wd FROM withdrawals WHERE id = p_withdrawal_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'WITHDRAWAL_NOT_FOUND');
  END IF;
  IF v_wd.status = 'FAILED' THEN
    RETURN jsonb_build_object('ok', TRUE, 'idempotent', TRUE);
  END IF;
  IF v_wd.status NOT IN ('PENDING', 'PROCESSING') THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'INVALID_STATUS');
  END IF;

  UPDATE withdrawals
  SET status = 'FAILED',
      failure_reason = p_reason
  WHERE id = v_wd.id;

  SELECT id INTO v_hold_acct FROM ledger_accounts WHERE merchant_id = v_wd.merchant_id AND account_type = 'merchant_hold' LIMIT 1;
  SELECT id INTO v_avail_acct FROM ledger_accounts WHERE merchant_id = v_wd.merchant_id AND account_type = 'merchant_available' LIMIT 1;

  INSERT INTO ledger_entries (transaction_id, reference_id, journal_group_id, user_id, merchant_id, account_id, debit, credit, amount, transaction_type, description)
  VALUES
    (v_wd.id, v_wd.reference_id, v_journal, v_wd.user_id, v_wd.merchant_id, v_hold_acct, v_wd.total_debited, 0, v_wd.total_debited, 'WITHDRAWAL_REFUND', 'Refund failed withdrawal hold'),
    (v_wd.id, v_wd.reference_id, v_journal, v_wd.user_id, v_wd.merchant_id, v_avail_acct, 0, v_wd.total_debited, v_wd.total_debited, 'WITHDRAWAL_REFUND', 'Returned to merchant available balance');

  UPDATE balances
  SET held_balance = GREATEST(held_balance - v_wd.total_debited, 0),
      available_balance = available_balance + v_wd.total_debited,
      withdrawable_balance = withdrawable_balance + v_wd.total_debited,
      updated_at = NOW()
  WHERE merchant_id = v_wd.merchant_id;

  INSERT INTO notifications (user_id, merchant_id, title, message, category, action_url)
  VALUES (v_wd.user_id, v_wd.merchant_id, 'Pencairan Gagal - Dana Dikembalikan', 'Pencairan ' || v_wd.reference_id || ' gagal dan dana sebesar Rp' || v_wd.total_debited || ' telah dikembalikan ke saldo tersedia.', 'withdrawal', '/dashboard/withdrawals');

  RETURN jsonb_build_object('ok', TRUE, 'idempotent', FALSE);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Execute settlement batch (1.5% platform fee, double-entry ledger)
CREATE OR REPLACE FUNCTION execute_merchant_settlement(
  p_merchant_id UUID,
  p_settlement_ref TEXT,
  p_fee_rate NUMERIC DEFAULT 0.0150,
  p_schedule_type settlement_schedule DEFAULT 'daily',
  p_provider_name TEXT DEFAULT 'unconfigured'
)
RETURNS JSONB AS $$
DECLARE
  v_gross BIGINT := 0;
  v_provider_fees BIGINT := 0;
  v_count INTEGER := 0;
  v_base_amount BIGINT := 0;
  v_platform_fee BIGINT := 0;
  v_net BIGINT := 0;
  v_settlement_id UUID;
  v_user_id UUID;
  v_pending_acct UUID;
  v_avail_acct UUID;
  v_rev_acct UUID;
  v_journal UUID := gen_random_uuid();
  v_tx RECORD;
BEGIN
  SELECT user_id INTO v_user_id FROM merchants WHERE id = p_merchant_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'error', 'MERCHANT_NOT_FOUND');
  END IF;

  SELECT
    COALESCE(SUM(amount), 0),
    COALESCE(SUM(provider_fee), 0),
    COUNT(*)
  INTO v_gross, v_provider_fees, v_count
  FROM transactions
  WHERE merchant_id = p_merchant_id
    AND status = 'PAID'
    AND settled_at IS NULL;

  IF v_count = 0 THEN
    RETURN jsonb_build_object('ok', TRUE, 'settled', FALSE, 'reason', 'NO_ELIGIBLE_TRANSACTIONS');
  END IF;

  v_base_amount := v_gross - v_provider_fees;
  v_platform_fee := ROUND(v_base_amount * p_fee_rate, 0);
  v_net := v_base_amount - v_platform_fee;

  INSERT INTO settlements (
    merchant_id, settlement_ref, schedule_type, period_start, period_end,
    gross_amount, provider_fee_amount, platform_fee_rate, platform_fee_amount, net_amount,
    transaction_count, provider_name, status, settled_at
  )
  VALUES (
    p_merchant_id, p_settlement_ref, p_schedule_type, NOW() - INTERVAL '24 hours', NOW(),
    v_gross, v_provider_fees, p_fee_rate, v_platform_fee, v_net,
    v_count, p_provider_name, 'COMPLETED', NOW()
  )
  RETURNING id INTO v_settlement_id;

  FOR v_tx IN
    SELECT id, amount, provider_fee
    FROM transactions
    WHERE merchant_id = p_merchant_id AND status = 'PAID' AND settled_at IS NULL
    FOR UPDATE
  LOOP
    INSERT INTO settlement_items (settlement_id, transaction_id, gross_amount, provider_fee, platform_fee, net_amount)
    VALUES (
      v_settlement_id,
      v_tx.id,
      v_tx.amount,
      v_tx.provider_fee,
      ROUND((v_tx.amount - v_tx.provider_fee) * p_fee_rate, 0),
      (v_tx.amount - v_tx.provider_fee) - ROUND((v_tx.amount - v_tx.provider_fee) * p_fee_rate, 0)
    );

    UPDATE transactions SET settled_at = NOW() WHERE id = v_tx.id;
  END LOOP;

  SELECT id INTO v_pending_acct FROM ledger_accounts WHERE merchant_id = p_merchant_id AND account_type = 'merchant_pending' LIMIT 1;
  SELECT id INTO v_avail_acct FROM ledger_accounts WHERE merchant_id = p_merchant_id AND account_type = 'merchant_available' LIMIT 1;
  SELECT id INTO v_rev_acct FROM ledger_accounts WHERE account_code = 'SYS_PLATFORM_REV_SETTLEMENT';

  INSERT INTO ledger_entries (transaction_id, reference_id, journal_group_id, user_id, merchant_id, account_id, debit, credit, amount, transaction_type, description)
  VALUES
    (v_settlement_id, p_settlement_ref, v_journal, v_user_id, p_merchant_id, v_pending_acct, v_base_amount, 0, v_base_amount, 'SETTLEMENT_COMPLETED', 'Move pending balance to settlement'),
    (v_settlement_id, p_settlement_ref, v_journal, v_user_id, p_merchant_id, v_avail_acct, 0, v_net, v_net, 'SETTLEMENT_COMPLETED', 'Net settlement credited to available balance'),
    (v_settlement_id, p_settlement_ref, v_journal, v_user_id, p_merchant_id, v_rev_acct, 0, v_platform_fee, v_platform_fee, 'PLATFORM_SETTLEMENT_FEE', 'Platform settlement fee (1.5%)');

  UPDATE balances
  SET pending_balance = GREATEST(pending_balance - v_base_amount, 0),
      available_balance = available_balance + v_net,
      withdrawable_balance = withdrawable_balance + v_net,
      updated_at = NOW()
  WHERE merchant_id = p_merchant_id;

  INSERT INTO platform_fees (merchant_id, source_type, source_id, reference_id, gross_amount, platform_fee_amount, provider_fee_amount, net_platform_revenue)
  VALUES (p_merchant_id, 'settlement', v_settlement_id, p_settlement_ref, v_base_amount, v_platform_fee, v_provider_fees, v_platform_fee)
  ON CONFLICT (source_type, source_id) DO NOTHING;

  INSERT INTO notifications (user_id, merchant_id, title, message, category, action_url)
  VALUES (v_user_id, p_merchant_id, 'Settlement Selesai', 'Settlement ' || p_settlement_ref || ' sebesar Rp' || v_net || ' (setelah biaya 1,5%) telah masuk saldo tersedia.', 'settlement', '/dashboard/settlement');

  RETURN jsonb_build_object(
    'ok', TRUE,
    'settled', TRUE,
    'settlement_id', v_settlement_id,
    'gross_amount', v_gross,
    'platform_fee_amount', v_platform_fee,
    'net_amount', v_net,
    'transaction_count', v_count
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Restrict financial RPC execution strictly to service_role
REVOKE ALL ON FUNCTION record_payment_paid(UUID, TEXT, TEXT, BIGINT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION request_withdrawal_hold(UUID, UUID, TEXT, TEXT, payout_method_type, TEXT, TEXT, TEXT, TEXT, BIGINT, BIGINT, TEXT, TIMESTAMPTZ, TEXT, payment_env) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION finalize_withdrawal_success(UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION finalize_withdrawal_failed(UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION execute_merchant_settlement(UUID, TEXT, NUMERIC, settlement_schedule, TEXT) FROM PUBLIC, anon, authenticated;

-- ============================================================
-- ROW LEVEL SECURITY (RLS) - Idempotent policies
-- ============================================================

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE merchants ENABLE ROW LEVEL SECURITY;
ALTER TABLE merchant_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE uploaded_qris ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE settlement_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE payout_destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_endpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE provider_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE provider_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_fees ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_request_logs ENABLE ROW LEVEL SECURITY;

-- profiles
DROP POLICY IF EXISTS "profiles_select_own" ON profiles;
CREATE POLICY "profiles_select_own" ON profiles FOR SELECT USING (id = auth.uid() OR is_admin());
DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
CREATE POLICY "profiles_update_own" ON profiles FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND role = (SELECT role FROM profiles WHERE id = auth.uid()));

-- merchants
DROP POLICY IF EXISTS "merchants_select_own" ON merchants;
CREATE POLICY "merchants_select_own" ON merchants FOR SELECT USING (user_id = auth.uid() OR is_admin());
DROP POLICY IF EXISTS "merchants_update_own" ON merchants;
CREATE POLICY "merchants_update_own" ON merchants FOR UPDATE USING (user_id = auth.uid() OR is_admin());

-- merchant_settings
DROP POLICY IF EXISTS "merchant_settings_select" ON merchant_settings;
CREATE POLICY "merchant_settings_select" ON merchant_settings FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());
DROP POLICY IF EXISTS "merchant_settings_update" ON merchant_settings;
CREATE POLICY "merchant_settings_update" ON merchant_settings FOR UPDATE USING (user_owns_merchant(merchant_id) OR is_admin());

-- payment_methods
DROP POLICY IF EXISTS "payment_methods_select" ON payment_methods;
CREATE POLICY "payment_methods_select" ON payment_methods FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());
DROP POLICY IF EXISTS "payment_methods_update" ON payment_methods;
CREATE POLICY "payment_methods_update" ON payment_methods FOR UPDATE USING (user_owns_merchant(merchant_id) OR is_admin());

-- uploaded_qris
DROP POLICY IF EXISTS "uploaded_qris_select" ON uploaded_qris;
CREATE POLICY "uploaded_qris_select" ON uploaded_qris FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());
DROP POLICY IF EXISTS "uploaded_qris_insert" ON uploaded_qris;
CREATE POLICY "uploaded_qris_insert" ON uploaded_qris FOR INSERT WITH CHECK (user_owns_merchant(merchant_id));
DROP POLICY IF EXISTS "uploaded_qris_update" ON uploaded_qris;
CREATE POLICY "uploaded_qris_update" ON uploaded_qris FOR UPDATE USING (user_owns_merchant(merchant_id) OR is_admin());
DROP POLICY IF EXISTS "uploaded_qris_delete" ON uploaded_qris;
CREATE POLICY "uploaded_qris_delete" ON uploaded_qris FOR DELETE USING (user_owns_merchant(merchant_id) OR is_admin());

-- transactions (READ-ONLY for clients)
DROP POLICY IF EXISTS "transactions_select" ON transactions;
CREATE POLICY "transactions_select" ON transactions FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());

-- payment_sessions (READ-ONLY for clients)
DROP POLICY IF EXISTS "payment_sessions_select" ON payment_sessions;
CREATE POLICY "payment_sessions_select" ON payment_sessions FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());

-- balances (READ-ONLY for clients)
DROP POLICY IF EXISTS "balances_select" ON balances;
CREATE POLICY "balances_select" ON balances FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());

-- ledger_accounts & ledger_entries (READ-ONLY for clients)
DROP POLICY IF EXISTS "ledger_accounts_select" ON ledger_accounts;
CREATE POLICY "ledger_accounts_select" ON ledger_accounts FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());
DROP POLICY IF EXISTS "ledger_entries_select" ON ledger_entries;
CREATE POLICY "ledger_entries_select" ON ledger_entries FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());

-- settlements & items (READ-ONLY for clients)
DROP POLICY IF EXISTS "settlements_select" ON settlements;
CREATE POLICY "settlements_select" ON settlements FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());
DROP POLICY IF EXISTS "settlement_items_select" ON settlement_items;
CREATE POLICY "settlement_items_select" ON settlement_items FOR SELECT USING (
  EXISTS (SELECT 1 FROM settlements s WHERE s.id = settlement_items.settlement_id AND (user_owns_merchant(s.merchant_id) OR is_admin()))
);

-- withdrawals (READ-ONLY for clients)
DROP POLICY IF EXISTS "withdrawals_select" ON withdrawals;
CREATE POLICY "withdrawals_select" ON withdrawals FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());

-- payout_destinations
DROP POLICY IF EXISTS "payout_destinations_select" ON payout_destinations;
CREATE POLICY "payout_destinations_select" ON payout_destinations FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());
DROP POLICY IF EXISTS "payout_destinations_insert" ON payout_destinations;
CREATE POLICY "payout_destinations_insert" ON payout_destinations FOR INSERT WITH CHECK (user_owns_merchant(merchant_id));
DROP POLICY IF EXISTS "payout_destinations_delete" ON payout_destinations;
CREATE POLICY "payout_destinations_delete" ON payout_destinations FOR DELETE USING (user_owns_merchant(merchant_id) OR is_admin());

-- api_keys
DROP POLICY IF EXISTS "api_keys_select" ON api_keys;
CREATE POLICY "api_keys_select" ON api_keys FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());

-- webhook_endpoints & deliveries
DROP POLICY IF EXISTS "webhook_endpoints_select" ON webhook_endpoints;
CREATE POLICY "webhook_endpoints_select" ON webhook_endpoints FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());
DROP POLICY IF EXISTS "webhook_deliveries_select" ON webhook_deliveries;
CREATE POLICY "webhook_deliveries_select" ON webhook_deliveries FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());

-- provider_accounts & provider_events (ADMIN ONLY)
DROP POLICY IF EXISTS "provider_accounts_admin" ON provider_accounts;
CREATE POLICY "provider_accounts_admin" ON provider_accounts FOR ALL USING (is_admin());
DROP POLICY IF EXISTS "provider_events_admin" ON provider_events;
CREATE POLICY "provider_events_admin" ON provider_events FOR SELECT USING (is_admin());

-- platform_fees (ADMIN ONLY)
DROP POLICY IF EXISTS "platform_fees_admin" ON platform_fees;
CREATE POLICY "platform_fees_admin" ON platform_fees FOR SELECT USING (is_admin());

-- notifications
DROP POLICY IF EXISTS "notifications_select" ON notifications;
CREATE POLICY "notifications_select" ON notifications FOR SELECT USING (user_id = auth.uid() OR is_admin());
DROP POLICY IF EXISTS "notifications_update" ON notifications;
CREATE POLICY "notifications_update" ON notifications FOR UPDATE USING (user_id = auth.uid());

-- audit_logs
DROP POLICY IF EXISTS "audit_logs_select" ON audit_logs;
CREATE POLICY "audit_logs_select" ON audit_logs FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());

-- support_tickets
DROP POLICY IF EXISTS "support_tickets_select" ON support_tickets;
CREATE POLICY "support_tickets_select" ON support_tickets FOR SELECT USING (user_id = auth.uid() OR is_admin());
DROP POLICY IF EXISTS "support_tickets_insert" ON support_tickets;
CREATE POLICY "support_tickets_insert" ON support_tickets FOR INSERT WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "support_tickets_update_admin" ON support_tickets;
CREATE POLICY "support_tickets_update_admin" ON support_tickets FOR UPDATE USING (is_admin());

-- platform_config
DROP POLICY IF EXISTS "platform_config_select" ON platform_config;
CREATE POLICY "platform_config_select" ON platform_config FOR SELECT TO authenticated USING (TRUE);
DROP POLICY IF EXISTS "platform_config_admin" ON platform_config;
CREATE POLICY "platform_config_admin" ON platform_config FOR ALL USING (is_admin());

-- api_request_logs
DROP POLICY IF EXISTS "api_request_logs_select" ON api_request_logs;
CREATE POLICY "api_request_logs_select" ON api_request_logs FOR SELECT USING (user_owns_merchant(merchant_id) OR is_admin());

-- ============================================================
-- STORAGE BUCKET: qris-images (idempotent)
-- ============================================================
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

DROP POLICY IF EXISTS "qris_images_auth_delete" ON storage.objects;
CREATE POLICY "qris_images_auth_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'qris-images' AND (storage.foldername(name))[1] = auth.uid()::TEXT);
