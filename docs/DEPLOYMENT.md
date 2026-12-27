# Panduan Konfigurasi & Deployment NusaPay

## 1. Konfigurasi Supabase

1. Buat project baru di [Supabase](https://supabase.com).
2. Buka **SQL Editor** dan jalankan file berikut secara berurutan:
   - `supabase/migrations/00001_initial_schema.sql`
   - `supabase/migrations/00002_rls_and_functions.sql`
   - `supabase/seed.sql`
3. Buka **Project Settings → API** dan salin:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (**HANYA untuk server/Vercel, jangan pernah dikirim ke browser**)
4. Buka **Authentication → URL Configuration**:
   - Set **Site URL** ke domain Vercel Anda (atau `http://localhost:3000` saat lokal).
   - Tambahkan Redirect URL: `https://<domain-anda>/api/auth/callback`
5. Untuk menjadikan sebuah akun sebagai **Administrator**:
   ```sql
   UPDATE profiles SET role = 'admin' WHERE email = 'admin@domain-anda.com';
   ```

## 2. Konfigurasi Payment Provider (Sandbox / Production)

NusaPay menggunakan arsitektur adapter di `lib/providers/`:
- `PAYMENT_PROVIDER=unconfigured` (default): Mode Sandbox aman. Tidak membuat transaksi palsu.
- `PAYMENT_PROVIDER=xendit`: Mendukung Dynamic QRIS (`POST /qr_codes`), Invoice / Payment Link (`POST /v2/invoices`), Disbursement (`POST /disbursements`), dan verifikasi webhook `x-callback-token`.
- `PAYMENT_PROVIDER=midtrans`: Mendukung Dynamic QRIS (`POST /v2/charge`) dan verifikasi webhook SHA-512.

Atur webhook URL di dashboard provider Anda ke:
```
https://<domain-anda>/api/webhooks/provider
```

## 3. Deployment ke Vercel

1. Push repository ke GitHub (pastikan `.env.local` tidak ikut ter-commit).
2. Import repository di [Vercel](https://vercel.com).
3. Masukkan seluruh Environment Variables dari `.env.example`.
4. `vercel.json` sudah mengonfigurasi Vercel Cron setiap jam untuk `/api/cron/settlements`. Wajib isi `CRON_SECRET` di Vercel Environment Variables agar endpoint cron terproteksi.
5. Klik **Deploy**.

## 4. Pengujian Sandbox

1. Daftar akun merchant baru di `/register` dan verifikasi email.
2. Masuk ke `/dashboard/settings/security` untuk membuat PIN transaksi 6 digit.
3. Unggah gambar QRIS statis di `/dashboard/qris` dan uji preview / aktifkan / hapus.
4. Buat API Key di `/dashboard/api-settings` (simpan Secret Key karena hanya muncul sekali).
5. Uji endpoint `POST /api/v1/payments`, `GET /api/v1/balance`, dan `POST /api/v1/webhooks/test`.
6. Jalankan `npm test` untuk memverifikasi perhitungan settlement 1,5%, biaya pencairan Rp1.500, PIN lockout, HMAC signature, dan anti-replay.

## 5. Aktivasi Production

Lakukan hanya setelah pengajuan merchant Anda **disetujui** oleh payment provider berizin:
1. Ganti `PAYMENT_PROVIDER_SECRET_KEY`, `PAYMENT_PROVIDER_WEBHOOK_SECRET`, dan `PAYOUT_PROVIDER_SECRET_KEY` dengan kunci Live/Production di Vercel.
2. Ubah `PAYMENT_ENV=production` dan `NEXT_PUBLIC_PAYMENT_ENV=production`.
3. Lakukan uji coba transaksi nominal kecil dan konfirmasi webhook sah masuk serta settlement tercatat akurat.
