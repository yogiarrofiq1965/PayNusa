-- ============================================================
-- PayNusa Seed Data (Initial Configuration Only - NO Fake Transactions)
-- ============================================================

INSERT INTO platform_config (key, value, description)
VALUES
  ('settlement_fee_percent', '1.5'::jsonb, 'Biaya layanan settlement platform sebesar 1,5% dari dana hak merchant'),
  ('withdrawal_fee_idr', '1500'::jsonb, 'Biaya transfer platform per pencairan berhasil (Rp1.500)'),
  ('min_withdrawal_idr', '10000'::jsonb, 'Nominal minimum pencairan dana dalam IDR'),
  ('max_withdrawal_idr', '100000000'::jsonb, 'Nominal maksimum pencairan dana per transaksi dalam IDR'),
  ('default_settlement_schedule', '"daily"'::jsonb, 'Jadwal settlement default (WIB / Asia/Jakarta)'),
  ('active_environment', '"sandbox"'::jsonb, 'Mode operasional default sebelum kredensial produksi disetujui')
ON CONFLICT (key) DO NOTHING;

INSERT INTO provider_accounts (
  provider_name, display_name, environment, is_enabled,
  supports_qris, supports_dynamic_qris, supports_disbursement, supports_auto_settlement,
  config_metadata
)
VALUES
  (
    'xendit',
    'Xendit (Indonesia)',
    'sandbox',
    FALSE,
    TRUE,
    TRUE,
    TRUE,
    FALSE,
    '{"env_keys": ["PAYMENT_PROVIDER_SECRET_KEY", "PAYMENT_PROVIDER_WEBHOOK_SECRET"], "docs": "https://developers.xendit.co"}'::jsonb
  ),
  (
    'midtrans',
    'Midtrans (Indonesia)',
    'sandbox',
    FALSE,
    TRUE,
    TRUE,
    FALSE,
    FALSE,
    '{"env_keys": ["PAYMENT_PROVIDER_SECRET_KEY", "PAYMENT_PROVIDER_PUBLIC_KEY"], "docs": "https://docs.midtrans.com"}'::jsonb
  ),
  (
    'unconfigured',
    'Belum Terkonfigurasi (Sandbox)',
    'sandbox',
    TRUE,
    FALSE,
    FALSE,
    FALSE,
    FALSE,
    '{"note": "Tambahkan API credential provider di environment variables untuk mengaktifkan QRIS dinamis dan disbursement sungguhan."}'::jsonb
  )
ON CONFLICT (provider_name) DO NOTHING;
