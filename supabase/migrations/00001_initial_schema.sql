-- ============================================================
-- PayNusa Payment Gateway - Migration 00001: Initial Schema
-- Idempotent: aman dijalankan ulang di Supabase SQL Editor.
-- All timestamps stored in UTC (TIMESTAMPTZ).
-- Monetary amounts stored in integer IDR (BIGINT) to prevent
-- floating-point rounding errors.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Custom enums (idempotent)
DO $$ BEGIN CREATE TYPE user_role AS ENUM ('user', 'admin'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE merchant_status AS ENUM ('pending_verification', 'active', 'suspended', 'rejected'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE payment_env AS ENUM ('sandbox', 'production'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE transaction_status AS ENUM ('PENDING', 'PAID', 'EXPIRED', 'FAILED', 'REFUNDED', 'DISPUTED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE qris_type AS ENUM ('uploaded_static', 'provider_dynamic'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE settlement_schedule AS ENUM ('realtime', 'hourly_1', 'hourly_6', 'hourly_12', 'daily', 'custom'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE settlement_status AS ENUM ('SCHEDULED', 'PROCESSING', 'COMPLETED', 'FAILED', 'MANUAL_REQUIRED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE withdrawal_status AS ENUM ('PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE payout_method_type AS ENUM ('bank_transfer', 'ewallet'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE ledger_account_type AS ENUM (
    'provider_clearing',
    'provider_disbursement',
    'merchant_pending',
    'merchant_available',
    'merchant_settlement',
    'merchant_hold',
    'platform_revenue_settlement',
    'platform_revenue_withdrawal',
    'provider_fee_expense'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN CREATE TYPE ticket_status AS ENUM ('open', 'in_progress', 'resolved', 'closed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Utility: auto-update updated_at
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. profiles (extends auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  role user_role NOT NULL DEFAULT 'user',
  avatar_url TEXT,
  transaction_pin_hash TEXT,
  pin_failed_attempts INTEGER NOT NULL DEFAULT 0,
  pin_locked_until TIMESTAMPTZ,
  pin_updated_at TIMESTAMPTZ,
  two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2. merchants
CREATE TABLE IF NOT EXISTS merchants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  merchant_code TEXT NOT NULL UNIQUE,
  business_name TEXT NOT NULL,
  business_category TEXT,
  business_description TEXT,
  business_email TEXT,
  business_phone TEXT,
  business_address TEXT,
  website_url TEXT,
  logo_url TEXT,
  status merchant_status NOT NULL DEFAULT 'pending_verification',
  kyc_provider_status TEXT NOT NULL DEFAULT 'not_started',
  kyc_notes TEXT,
  environment payment_env NOT NULL DEFAULT 'sandbox',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_merchants_user_id ON merchants(user_id);
DROP TRIGGER IF EXISTS trg_merchants_updated_at ON merchants;
CREATE TRIGGER trg_merchants_updated_at BEFORE UPDATE ON merchants
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. merchant_settings
CREATE TABLE IF NOT EXISTS merchant_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL UNIQUE REFERENCES merchants(id) ON DELETE CASCADE,
  settlement_schedule settlement_schedule NOT NULL DEFAULT 'daily',
  settlement_custom_hour INTEGER CHECK (settlement_custom_hour BETWEEN 0 AND 23),
  auto_settlement_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  notify_email_payment BOOLEAN NOT NULL DEFAULT TRUE,
  notify_email_withdrawal BOOLEAN NOT NULL DEFAULT TRUE,
  notify_email_settlement BOOLEAN NOT NULL DEFAULT TRUE,
  callback_url TEXT,
  return_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
DROP TRIGGER IF EXISTS trg_merchant_settings_updated_at ON merchant_settings;
CREATE TRIGGER trg_merchant_settings_updated_at BEFORE UPDATE ON merchant_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4. payment_methods
CREATE TABLE IF NOT EXISTS payment_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'qris',
  provider_name TEXT NOT NULL DEFAULT 'unconfigured',
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  supports_dynamic_qris BOOLEAN NOT NULL DEFAULT FALSE,
  supports_auto_webhook BOOLEAN NOT NULL DEFAULT FALSE,
  provider_fee_percent NUMERIC(6,4) NOT NULL DEFAULT 0,
  provider_fee_fixed BIGINT NOT NULL DEFAULT 0,
  min_amount BIGINT NOT NULL DEFAULT 1000,
  max_amount BIGINT NOT NULL DEFAULT 10000000,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(merchant_id, code)
);
CREATE INDEX IF NOT EXISTS idx_payment_methods_merchant_id ON payment_methods(merchant_id);
DROP TRIGGER IF EXISTS trg_payment_methods_updated_at ON payment_methods;
CREATE TRIGGER trg_payment_methods_updated_at BEFORE UPDATE ON payment_methods
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 5. uploaded_qris
CREATE TABLE IF NOT EXISTS uploaded_qris (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  store_name TEXT NOT NULL,
  qris_type qris_type NOT NULL DEFAULT 'uploaded_static',
  image_url TEXT,
  storage_path TEXT,
  qris_payload TEXT,
  provider_name TEXT,
  provider_merchant_ref TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_uploaded_qris_merchant_id ON uploaded_qris(merchant_id);
DROP TRIGGER IF EXISTS trg_uploaded_qris_updated_at ON uploaded_qris;
CREATE TRIGGER trg_uploaded_qris_updated_at BEFORE UPDATE ON uploaded_qris
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 6. transactions
CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reference_id TEXT NOT NULL UNIQUE,
  external_id TEXT,
  idempotency_key TEXT,
  customer_name TEXT,
  customer_email TEXT,
  customer_phone TEXT,
  description TEXT,
  amount BIGINT NOT NULL CHECK (amount > 0),
  provider_fee BIGINT NOT NULL DEFAULT 0 CHECK (provider_fee >= 0),
  platform_fee BIGINT NOT NULL DEFAULT 0 CHECK (platform_fee >= 0),
  net_amount BIGINT NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'IDR',
  payment_method TEXT NOT NULL DEFAULT 'QRIS',
  qris_id UUID REFERENCES uploaded_qris(id) ON DELETE SET NULL,
  qris_payload TEXT,
  payment_url TEXT,
  provider_name TEXT NOT NULL DEFAULT 'unconfigured',
  provider_reference TEXT,
  environment payment_env NOT NULL DEFAULT 'sandbox',
  status transaction_status NOT NULL DEFAULT 'PENDING',
  settled_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  expired_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(merchant_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_transactions_merchant_id ON transactions(merchant_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(status);
CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_provider_ref ON transactions(provider_reference);
DROP TRIGGER IF EXISTS trg_transactions_updated_at ON transactions;
CREATE TRIGGER trg_transactions_updated_at BEFORE UPDATE ON transactions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 7. payment_sessions
CREATE TABLE IF NOT EXISTS payment_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  session_token TEXT NOT NULL UNIQUE,
  provider_name TEXT NOT NULL,
  provider_session_id TEXT,
  qris_string TEXT,
  qris_image_url TEXT,
  checkout_url TEXT,
  raw_response JSONB NOT NULL DEFAULT '{}'::jsonb,
  expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payment_sessions_tx ON payment_sessions(transaction_id);
DROP TRIGGER IF EXISTS trg_payment_sessions_updated_at ON payment_sessions;
CREATE TRIGGER trg_payment_sessions_updated_at BEFORE UPDATE ON payment_sessions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 8. balances (derived snapshot - NEVER editable by client/merchant directly)
CREATE TABLE IF NOT EXISTS balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL UNIQUE REFERENCES merchants(id) ON DELETE CASCADE,
  currency TEXT NOT NULL DEFAULT 'IDR',
  pending_balance BIGINT NOT NULL DEFAULT 0 CHECK (pending_balance >= 0),
  available_balance BIGINT NOT NULL DEFAULT 0 CHECK (available_balance >= 0),
  settlement_balance BIGINT NOT NULL DEFAULT 0 CHECK (settlement_balance >= 0),
  withdrawable_balance BIGINT NOT NULL DEFAULT 0 CHECK (withdrawable_balance >= 0),
  held_balance BIGINT NOT NULL DEFAULT 0 CHECK (held_balance >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. ledger_accounts
CREATE TABLE IF NOT EXISTS ledger_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
  account_code TEXT NOT NULL UNIQUE,
  account_name TEXT NOT NULL,
  account_type ledger_account_type NOT NULL,
  currency TEXT NOT NULL DEFAULT 'IDR',
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ledger_accounts_merchant_id ON ledger_accounts(merchant_id);

-- 10. ledger_entries (immutable double-entry accounting journal)
CREATE TABLE IF NOT EXISTS ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID,
  reference_id TEXT NOT NULL,
  journal_group_id UUID NOT NULL,
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  merchant_id UUID REFERENCES merchants(id) ON DELETE SET NULL,
  account_id UUID NOT NULL REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
  debit BIGINT NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit BIGINT NOT NULL DEFAULT 0 CHECK (credit >= 0),
  amount BIGINT NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'IDR',
  transaction_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'POSTED',
  description TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_merchant_id ON ledger_entries(merchant_id);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_reference_id ON ledger_entries(reference_id);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_journal_group ON ledger_entries(journal_group_id);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_created_at ON ledger_entries(created_at DESC);

-- 11. settlements
CREATE TABLE IF NOT EXISTS settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  settlement_ref TEXT NOT NULL UNIQUE,
  schedule_type settlement_schedule NOT NULL DEFAULT 'daily',
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  gross_amount BIGINT NOT NULL CHECK (gross_amount >= 0),
  provider_fee_amount BIGINT NOT NULL DEFAULT 0 CHECK (provider_fee_amount >= 0),
  platform_fee_rate NUMERIC(6,4) NOT NULL DEFAULT 0.0150,
  platform_fee_amount BIGINT NOT NULL DEFAULT 0 CHECK (platform_fee_amount >= 0),
  net_amount BIGINT NOT NULL CHECK (net_amount >= 0),
  transaction_count INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'IDR',
  provider_name TEXT NOT NULL DEFAULT 'unconfigured',
  provider_settlement_ref TEXT,
  status settlement_status NOT NULL DEFAULT 'SCHEDULED',
  notes TEXT,
  settled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_settlements_merchant_id ON settlements(merchant_id);
CREATE INDEX IF NOT EXISTS idx_settlements_status ON settlements(status);
DROP TRIGGER IF EXISTS trg_settlements_updated_at ON settlements;
CREATE TRIGGER trg_settlements_updated_at BEFORE UPDATE ON settlements
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 12. settlement_items
CREATE TABLE IF NOT EXISTS settlement_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id UUID NOT NULL REFERENCES settlements(id) ON DELETE CASCADE,
  transaction_id UUID NOT NULL UNIQUE REFERENCES transactions(id) ON DELETE RESTRICT,
  gross_amount BIGINT NOT NULL CHECK (gross_amount >= 0),
  provider_fee BIGINT NOT NULL DEFAULT 0 CHECK (provider_fee >= 0),
  platform_fee BIGINT NOT NULL DEFAULT 0 CHECK (platform_fee >= 0),
  net_amount BIGINT NOT NULL CHECK (net_amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_settlement_items_settlement_id ON settlement_items(settlement_id);

-- 13. payout_destinations
CREATE TABLE IF NOT EXISTS payout_destinations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  method_type payout_method_type NOT NULL,
  channel_code TEXT NOT NULL,
  channel_name TEXT NOT NULL,
  account_number TEXT NOT NULL,
  account_holder_name TEXT NOT NULL,
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  provider_validation_ref TEXT,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(merchant_id, channel_code, account_number)
);
CREATE INDEX IF NOT EXISTS idx_payout_destinations_merchant_id ON payout_destinations(merchant_id);
DROP TRIGGER IF EXISTS trg_payout_destinations_updated_at ON payout_destinations;
CREATE TRIGGER trg_payout_destinations_updated_at BEFORE UPDATE ON payout_destinations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 14. withdrawals
CREATE TABLE IF NOT EXISTS withdrawals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  destination_id UUID REFERENCES payout_destinations(id) ON DELETE SET NULL,
  reference_id TEXT NOT NULL UNIQUE,
  idempotency_key TEXT UNIQUE,
  method_type payout_method_type NOT NULL,
  channel_code TEXT NOT NULL,
  channel_name TEXT NOT NULL,
  account_number TEXT NOT NULL,
  account_holder_name TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK (amount > 0),
  fee_amount BIGINT NOT NULL DEFAULT 1500 CHECK (fee_amount >= 0),
  total_debited BIGINT NOT NULL CHECK (total_debited = amount + fee_amount),
  currency TEXT NOT NULL DEFAULT 'IDR',
  payout_timing TEXT NOT NULL DEFAULT 'realtime' CHECK (payout_timing IN ('realtime', 'scheduled')),
  scheduled_for TIMESTAMPTZ,
  provider_name TEXT NOT NULL DEFAULT 'unconfigured',
  provider_reference TEXT,
  environment payment_env NOT NULL DEFAULT 'sandbox',
  status withdrawal_status NOT NULL DEFAULT 'PENDING',
  failure_reason TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_withdrawals_merchant_id ON withdrawals(merchant_id);
CREATE INDEX IF NOT EXISTS idx_withdrawals_status ON withdrawals(status);
DROP TRIGGER IF EXISTS trg_withdrawals_updated_at ON withdrawals;
CREATE TRIGGER trg_withdrawals_updated_at BEFORE UPDATE ON withdrawals
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 15. api_keys (NO plaintext secret stored - only hash and visible prefix)
CREATE TABLE IF NOT EXISTS api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Default API Key',
  key_prefix TEXT NOT NULL,
  api_key_hash TEXT NOT NULL UNIQUE,
  secret_hash TEXT NOT NULL,
  environment payment_env NOT NULL DEFAULT 'sandbox',
  permissions TEXT[] NOT NULL DEFAULT ARRAY['payments:read', 'payments:write', 'transactions:read', 'balance:read', 'settlements:read', 'withdrawals:write'],
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_api_keys_merchant_id ON api_keys(merchant_id);
DROP TRIGGER IF EXISTS trg_api_keys_updated_at ON api_keys;
CREATE TRIGGER trg_api_keys_updated_at BEFORE UPDATE ON api_keys
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 16. webhook_endpoints
CREATE TABLE IF NOT EXISTS webhook_endpoints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  description TEXT,
  secret_hash TEXT NOT NULL,
  events TEXT[] NOT NULL DEFAULT ARRAY[
    'payment.pending', 'payment.paid', 'payment.failed', 'payment.expired',
    'withdrawal.pending', 'withdrawal.success', 'withdrawal.failed',
    'settlement.created', 'settlement.completed'
  ],
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_webhook_endpoints_merchant_id ON webhook_endpoints(merchant_id);
DROP TRIGGER IF EXISTS trg_webhook_endpoints_updated_at ON webhook_endpoints;
CREATE TRIGGER trg_webhook_endpoints_updated_at BEFORE UPDATE ON webhook_endpoints
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 17. webhook_deliveries
CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint_id UUID NOT NULL REFERENCES webhook_endpoints(id) ON DELETE CASCADE,
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  event_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  signature TEXT,
  response_status INTEGER,
  response_body TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_retry_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DELIVERED', 'FAILED', 'RETRYING')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_merchant_id ON webhook_deliveries(merchant_id);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_status ON webhook_deliveries(status);
DROP TRIGGER IF EXISTS trg_webhook_deliveries_updated_at ON webhook_deliveries;
CREATE TRIGGER trg_webhook_deliveries_updated_at BEFORE UPDATE ON webhook_deliveries
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 18. provider_accounts
CREATE TABLE IF NOT EXISTS provider_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_name TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  environment payment_env NOT NULL DEFAULT 'sandbox',
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  supports_qris BOOLEAN NOT NULL DEFAULT FALSE,
  supports_dynamic_qris BOOLEAN NOT NULL DEFAULT FALSE,
  supports_disbursement BOOLEAN NOT NULL DEFAULT FALSE,
  supports_auto_settlement BOOLEAN NOT NULL DEFAULT FALSE,
  config_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
DROP TRIGGER IF EXISTS trg_provider_accounts_updated_at ON provider_accounts;
CREATE TRIGGER trg_provider_accounts_updated_at BEFORE UPDATE ON provider_accounts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 19. provider_events (webhook idempotency & audit log)
CREATE TABLE IF NOT EXISTS provider_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_name TEXT NOT NULL,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  reference_id TEXT,
  signature_valid BOOLEAN NOT NULL DEFAULT FALSE,
  payload JSONB NOT NULL,
  processed BOOLEAN NOT NULL DEFAULT FALSE,
  processed_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(provider_name, event_id)
);
CREATE INDEX IF NOT EXISTS idx_provider_events_reference ON provider_events(reference_id);

-- 20. platform_fees (internal revenue & fee transparency)
CREATE TABLE IF NOT EXISTS platform_fees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (source_type IN ('settlement', 'withdrawal')),
  source_id UUID NOT NULL,
  reference_id TEXT NOT NULL,
  gross_amount BIGINT NOT NULL,
  platform_fee_amount BIGINT NOT NULL CHECK (platform_fee_amount >= 0),
  provider_fee_amount BIGINT NOT NULL DEFAULT 0 CHECK (provider_fee_amount >= 0),
  net_platform_revenue BIGINT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'IDR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(source_type, source_id)
);
CREATE INDEX IF NOT EXISTS idx_platform_fees_created_at ON platform_fees(created_at DESC);

-- 21. notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'system',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  action_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id, is_read);

-- 22. audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  merchant_id UUID REFERENCES merchants(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  ip_address TEXT,
  user_agent TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_merchant_id ON audit_logs(merchant_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);

-- 23. support_tickets
CREATE TABLE IF NOT EXISTS support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  merchant_id UUID REFERENCES merchants(id) ON DELETE SET NULL,
  subject TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  message TEXT NOT NULL,
  admin_reply TEXT,
  status ticket_status NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_support_tickets_user_id ON support_tickets(user_id);
DROP TRIGGER IF EXISTS trg_support_tickets_updated_at ON support_tickets;
CREATE TRIGGER trg_support_tickets_updated_at BEFORE UPDATE ON support_tickets
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Platform configuration table (admin-managed)
CREATE TABLE IF NOT EXISTS platform_config (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  description TEXT,
  updated_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- API request logs (for Merchant API Settings history)
CREATE TABLE IF NOT EXISTS api_request_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  api_key_id UUID REFERENCES api_keys(id) ON DELETE SET NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  request_nonce TEXT,
  idempotency_key TEXT,
  response_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT,
  duration_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_api_request_logs_merchant_id ON api_request_logs(merchant_id, created_at DESC);
