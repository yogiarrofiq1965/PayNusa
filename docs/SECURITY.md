# Arsitektur Keamanan & Double-Entry Ledger NusaPay

## 1. Prinsip Keuangan
- Semua nominal disimpan sebagai `BIGINT` (integer IDR) untuk menghindari galat pembulatan floating point.
- Semua timestamp disimpan sebagai `TIMESTAMPTZ` (UTC) dan dikonversi ke `Asia/Jakarta` (WIB) di UI.
- Saldo merchant **tidak pernah** dapat diubah langsung oleh frontend atau client Supabase. Seluruh perubahan saldo melalui fungsi RPC PostgreSQL (`SECURITY DEFINER`) yang hanya boleh dieksekusi oleh `service_role`.
- Setiap pergerakan dana menghasilkan pasangan `debit` dan `credit` seimbang di tabel `ledger_entries`.

## 2. Idempotency
- Webhook provider disimpan di `provider_events` dengan constraint `UNIQUE(provider_name, event_id)`.
- Transaksi API v1 mendukung header `Idempotency-Key` dengan constraint `UNIQUE(merchant_id, idempotency_key)`.
- Pencairan dana menggunakan `idempotency_key` unik agar klik ganda atau retry tidak menyebabkan pencairan dua kali.

## 3. Keamanan Kredensial
- **PIN Transaksi:** di-hash dengan bcrypt (salt rounds 12), tidak pernah disimpan plaintext, verifikasi password wajib saat membuat/mengubah PIN, penguncian 15 menit setelah 5 kali salah.
- **API Key & Secret:** disimpan sebagai SHA-256 hash. Secret hanya ditampilkan sekali saat pembuatan atau rotasi.
- **Webhook Merchant:** ditandatangani HMAC-SHA256 pada header `X-NusaPay-Signature`.
- **Service Role Key:** hanya digunakan di `lib/supabase/admin.ts` untuk server routes, webhook, dan cron job.

## 4. Row Level Security (RLS)
- Seluruh 25 tabel mengaktifkan RLS.
- Merchant hanya dapat membaca data milik `merchant_id` sendiri.
- Tabel `platform_fees`, `provider_accounts`, dan `provider_events` dibatasi khusus `admin`.
