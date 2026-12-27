# NusaPay — Full Stack Payment Gateway Platform

Platform payment gateway modern dengan desain dashboard sederhana (terinspirasi dari `panel.otomatis.vip`), arsitektur provider modular, pencatatan double-entry ledger, QRIS management, settlement otomatis (1,5%), pencairan dana (Rp1.500), REST API v1, webhook bertanda tangan HMAC, dan Admin Dashboard.

## Teknologi Utama

- **Frontend:** Next.js 15 (App Router), TypeScript, Tailwind CSS v4, Radix UI / shadcn-style components, Lucide Icons, React Hook Form, Zod, Recharts
- **Backend & Database:** Supabase (PostgreSQL, Auth, Storage, Row Level Security, Realtime)
- **Integrasi Pembayaran:** Adapter pattern (`unconfigured`, `xendit`, `midtrans`)
- **Keamanan:** bcrypt PIN hashing + lockout, SHA-256 hashed API keys, HMAC-SHA256 signature + timestamp + nonce anti-replay, sliding-window rate limiter, security headers
- **Deployment:** Vercel + Vercel Cron (`/api/cron/settlements`)

## Menjalankan Secara Lokal

1. Install dependensi:
   ```bash
   npm install
   ```
2. Salin `.env.example` menjadi `.env.local` dan lengkapi kredensial Supabase Anda.
3. Jalankan migration SQL di Supabase SQL Editor secara berurutan:
   - `supabase/migrations/00001_initial_schema.sql`
   - `supabase/migrations/00002_rls_and_functions.sql`
   - `supabase/seed.sql`
4. Jalankan mode development:
   ```bash
   npm run dev
   ```
5. Jalankan pengujian otomatis:
   ```bash
   npm test
   ```
6. Verifikasi build produksi:
   ```bash
   npm run build
   ```

## Dokumentasi Lengkap

- Panduan deployment Vercel, Supabase, provider, Sandbox & aktivasi Production: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)
- Arsitektur keamanan, double-entry ledger & RLS: [`docs/SECURITY.md`](docs/SECURITY.md)
