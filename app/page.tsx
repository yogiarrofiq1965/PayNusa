import Link from "next/link";
import {
  QrCode,
  ShieldCheck,
  Zap,
  CalendarClock,
  Wallet,
  Code2,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const features = [
  {
    icon: QrCode,
    title: "QRIS Statis & Dinamis",
    desc: "Unggah QRIS toko Anda sendiri atau hubungkan provider resmi untuk QRIS dinamis dengan verifikasi otomatis via webhook.",
  },
  {
    icon: CalendarClock,
    title: "Settlement Transparan (1,5%)",
    desc: "Atur jadwal settlement real-time, 1 jam, 6 jam, 12 jam, harian, atau khusus (WIB) dengan rincian biaya platform jelas.",
  },
  {
    icon: Wallet,
    title: "Pencairan Bank & E-Wallet",
    desc: "Tarik dana ke BCA, BNI, BRI, Mandiri, DANA, GoPay, OVO, dan ShopeePay dengan biaya tetap Rp1.500 per pencairan berhasil.",
  },
  {
    icon: ShieldCheck,
    title: "Double-Entry Ledger & PIN",
    desc: "Setiap mutasi dicatat dengan akuntansi berpasangan. Pencairan dilindungi PIN keamanan 6 digit ter-hash dan penguncian otomatis.",
  },
  {
    icon: Code2,
    title: "REST API & Webhook Siap Pakai",
    desc: "Endpoint API v1 lengkap dengan autentikasi signature HMAC, timestamp, nonce anti-replay, rate limiting, dan retry webhook otomatis.",
  },
  {
    icon: Zap,
    title: "Mode Sandbox & Production",
    desc: "Uji seluruh alur dengan aman di Sandbox sebelum aktivasi kredensial provider resmi untuk transaksi Production.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      {/* Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-900 text-sm font-bold text-white shadow-sm">
              NP
            </div>
            <span className="text-lg font-bold tracking-tight text-indigo-950">
              NusaPay
            </span>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#fitur" className="hover:text-indigo-900">Fitur</a>
            <a href="#biaya" className="hover:text-indigo-900">Biaya</a>
            <a href="#integrasi" className="hover:text-indigo-900">API</a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <Button variant="ghost" size="sm" className="px-2.5 sm:px-4 sm:h-10 sm:text-sm" asChild>
              <Link href="/login">Masuk</Link>
            </Button>
            <Button size="sm" className="px-3 sm:px-4 sm:h-10 sm:text-sm" asChild>
              <Link href="/register">
                <span className="sm:hidden">Daftar</span>
                <span className="hidden sm:inline">Daftar Merchant</span>
                <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 sm:px-6 md:pt-24">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1 text-xs font-semibold text-indigo-900">
            Arsitektur Provider Modular • Siap Sandbox & Production
          </span>
          <h1 className="mt-6 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Payment Gateway Sederhana untuk Bisnis Digital Indonesia
          </h1>
          <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg">
            Kelola QRIS, transaksi real-time, settlement terjadwal, pencairan bank & e-wallet,
            serta REST API merchant dalam satu dashboard modern yang rapi dan mudah digunakan.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button size="lg" asChild>
              <Link href="/register">
                Mulai Sekarang Gratis
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/dashboard">Lihat Dashboard Merchant</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="fitur" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mb-10 text-center">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Semua yang Dibutuhkan Merchant Modern
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Tanpa tampilan perbankan yang rumit. Dirancang untuk kemudahan dan keamanan transaksi.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {features.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title} className="border-slate-200/80 bg-white">
                <CardContent className="p-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-900">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {item.desc}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Transparent Pricing */}
      <section id="biaya" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Card className="border-indigo-200 bg-white">
            <CardContent className="p-7">
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                Biaya Settlement Platform
              </p>
              <p className="mt-3 text-4xl font-bold text-slate-900 tabular-nums">1,5%</p>
              <p className="mt-2 text-sm text-slate-600">
                Dari jumlah dana yang menjadi hak merchant saat settlement diselesaikan.
              </p>
              <ul className="mt-5 space-y-2 text-sm text-slate-700">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Contoh: Settlement Rp100.000 → Biaya Rp1.500 → Diterima Rp98.500
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Biaya provider dipisahkan agar tidak dihitung dua kali
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white">
            <CardContent className="p-7">
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                Biaya Pencairan Dana (Withdraw)
              </p>
              <p className="mt-3 text-4xl font-bold text-slate-900 tabular-nums">Rp1.500</p>
              <p className="mt-2 text-sm text-slate-600">
                Biaya tetap per pencairan berhasil ke bank atau e-wallet yang didukung provider.
              </p>
              <ul className="mt-5 space-y-2 text-sm text-slate-700">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Contoh: Tarik Rp100.000 + Rp1.500 → Total potong Rp101.500
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Jika pencairan gagal, dana yang ditahan otomatis dikembalikan
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Integration Highlight */}
      <section id="integrasi" className="mx-auto max-w-6xl px-4 pb-20 pt-6 sm:px-6">
        <div className="rounded-2xl bg-indigo-950 p-8 text-white sm:p-10">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-2">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">
                Integrasi API Cepat & Aman
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-indigo-100">
                Gunakan endpoint standar{" "}
                <code className="rounded bg-indigo-900/80 px-1.5 py-0.5 text-xs">/api/v1/payments</code>,{" "}
                <code className="rounded bg-indigo-900/80 px-1.5 py-0.5 text-xs">/api/v1/transactions</code>,{" "}
                <code className="rounded bg-indigo-900/80 px-1.5 py-0.5 text-xs">/api/v1/balance</code>,{" "}
                <code className="rounded bg-indigo-900/80 px-1.5 py-0.5 text-xs">/api/v1/settlements</code>, dan{" "}
                <code className="rounded bg-indigo-900/80 px-1.5 py-0.5 text-xs">/api/v1/withdrawals</code>{" "}
                dengan autentikasi HMAC signature dan idempotency key.
              </p>
              <div className="mt-6">
                <Button variant="secondary" asChild>
                  <Link href="/register">Buat Akun & Ambil API Key</Link>
                </Button>
              </div>
            </div>
            <pre className="overflow-x-auto rounded-xl bg-slate-950/70 p-4 text-xs leading-relaxed text-indigo-100 border border-indigo-800/60">
{`POST /api/v1/payments
Headers:
  X-API-Key: np_test_...
  X-Timestamp: 1735232400
  X-Nonce: unique-uuid
  X-Signature: <hmac-sha256>
  Idempotency-Key: order-1001

{
  "amount": 50000,
  "payment_method": "QRIS",
  "customer_name": "Budi Santoso",
  "description": "Pembayaran Order #1001"
}`}
            </pre>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} NusaPay. Platform Payment Gateway Modular.</p>
          <p>Semua transaksi produksi wajib menggunakan API provider berizin.</p>
        </div>
      </footer>
    </div>
  );
}
