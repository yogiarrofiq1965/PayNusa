-- ============================================================
-- PayNusa Migration 00003: Fix "Database error saving new user"
-- Run this in Supabase SQL Editor to immediately fix signup &
-- manual user creation errors in auth.users.
-- ============================================================

-- 1. Fix helper functions with explicit search_path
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

-- 2. Fix handle_new_user() trigger function with explicit search_path,
--    qualified schema names, explicit enum casts, and safe conflict handling.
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
  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    split_part(v_email, '@', 1)
  );
  v_code := 'PN-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 8));

  -- Create or update profile safely (handles duplicate email/id gracefully)
  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (NEW.id, v_full_name, v_email, 'user'::public.user_role)
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        email = EXCLUDED.email,
        updated_at = NOW();

  -- Only create default merchant if this user does not already have one
  SELECT id INTO v_merchant_id
  FROM public.merchants
  WHERE user_id = NEW.id
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_merchant_id IS NULL THEN
    INSERT INTO public.merchants (
      user_id, merchant_code, business_name, business_email, status, environment
    )
    VALUES (
      NEW.id,
      v_code,
      v_full_name || ' Store',
      v_email,
      'pending_verification'::public.merchant_status,
      'sandbox'::public.payment_env
    )
    RETURNING id INTO v_merchant_id;

    INSERT INTO public.merchant_settings (
      merchant_id, settlement_schedule, auto_settlement_enabled
    )
    VALUES (
      v_merchant_id,
      'daily'::public.settlement_schedule,
      TRUE
    )
    ON CONFLICT (merchant_id) DO NOTHING;

    INSERT INTO public.balances (
      merchant_id, currency, pending_balance, available_balance,
      settlement_balance, withdrawable_balance, held_balance
    )
    VALUES (v_merchant_id, 'IDR', 0, 0, 0, 0, 0)
    ON CONFLICT (merchant_id) DO NOTHING;

    INSERT INTO public.payment_methods (
      merchant_id, code, name, category, provider_name,
      is_enabled, supports_dynamic_qris, supports_auto_webhook
    )
    VALUES
      (v_merchant_id, 'QRIS', 'QRIS (Dinamis / Statis)', 'qris', 'unconfigured', TRUE, FALSE, FALSE),
      (v_merchant_id, 'PAYMENT_LINK', 'Payment Link', 'link', 'unconfigured', FALSE, FALSE, FALSE)
    ON CONFLICT (merchant_id, code) DO NOTHING;

    INSERT INTO public.ledger_accounts (
      merchant_id, account_code, account_name, account_type, is_system
    )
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

-- 3. Re-attach trigger cleanly on auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 4. Ensure supabase_auth_admin has permissions needed during signup
GRANT USAGE ON SCHEMA public TO supabase_auth_admin;
GRANT ALL ON TABLE public.profiles TO supabase_auth_admin;
GRANT ALL ON TABLE public.merchants TO supabase_auth_admin;
GRANT ALL ON TABLE public.merchant_settings TO supabase_auth_admin;
GRANT ALL ON TABLE public.balances TO supabase_auth_admin;
GRANT ALL ON TABLE public.payment_methods TO supabase_auth_admin;
GRANT ALL ON TABLE public.ledger_accounts TO supabase_auth_admin;
