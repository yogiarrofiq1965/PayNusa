import Link from "next/link";
import {
  KeyRound,
  Webhook,
  Code2,
  ArrowRight,
  ShieldCheck,
  Server,
  Info,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { getProviderIntegrationSummary } from "@/lib/providers";

const REQUEST_EXAMPLE = `{
  "amount": 50000,
  "order_id": "ORDER-2026-0001",
  "payment_method": "QRIS",
  "description": "Pembayaran Pesanan #0001",
  "customer_reference": "CUST-8891"
}`;

const RESPONSE_EXAMPLE = `{
  "success": true,
  "data": {
    "transaction_id": "TXN-20261229-A1B2C3D4",
    "order_id": "ORDER-2026-0001",
    "amount": 50000,
    "payment_status": "PENDING",
    "qr_string": "00020101021226...",
    "qr_image_url": "https://provider.example/qr/...",
    "expired_at": "2026-12-29T03:00:00.000Z",
    "payment_reference": "prov_ref_123456"
  }
}`;

const NODE_EXAMPLE = `// Node.js (Backend Merchant — JANGAN taruh API secret di frontend)
import crypto from "crypto";

const apiKey = process.env.NUSAPAY_API_KEY;
const secretKey = process.env.NUSAPAY_SECRET_KEY;
const baseUrl = "https://nusapay-inky.vercel.app";

// 1. Buat permintaan QRIS dinamis dari website merchant
export async function createDynamicQris({ amount, orderId, description }) {
  const path = "/api/v1/payments/create";
  const body = JSON.stringify({
    amount, // Nominal ditentukan website merchant
    external_id: orderId,
    payment_method: "QRIS",
    description,
  });

  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomUUID();
  const bodyHash = crypto.createHash("sha256").update(body).digest("hex");
  const secretHash = crypto.createHash("sha256").update(secretKey).digest("hex");
  const canonical = \`\${timestamp}.\${nonce}.POST.\${path}.\${bodyHash}\`;
  const signature = crypto.createHmac("sha256", secretHash).update(canonical).digest("hex");

  const res = await fetch(\`\${baseUrl}\${path}\`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": apiKey,
      "X-Timestamp": timestamp,
      "X-Nonce": nonce,
      "X-Signature": signature,
      "Idempotency-Key": orderId,
    },
    body,
  });
  return res.json();
}

// 2. Cek status transaksi
export async function getPaymentStatus(transactionId) {
  const res = await fetch(\`\${baseUrl}/api/v1/payments/\${transactionId}\`, {
    headers: { "X-API-Key": apiKey },
  });
  return res.json();
}

// 3. Validasi signature webhook masuk di server merchant
export function verifyNusaPayWebhook(rawBody, incomingSignature, webhookSecretHash) {
  const expected = crypto
    .createHmac("sha256", webhookSecretHash)
    .update(rawBody)
    .digest("hex");
  return crypto.timingSafeEqual(Buffer.from(incomingSignature), Buffer.from(expected));
}`;

export function DynamicQrisPanel() {
  const provider = getProviderIntegrationSummary();

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-xs text-indigo-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
        <div className="space-y-1">
          <p className="text-sm font-semibold">
            QRIS Dinamis Dikelola Melalui API (Bukan Form Dashboard)
          </p>
          <p>
            NusaPay bertindak sebagai jembatan API pembayaran. Nominal, produk, harga, dan pesanan sepenuhnya dikendalikan oleh <strong>website merchant Anda</strong>. QRIS dinamis dihasilkan oleh payment provider berdasarkan request API dari backend merchant, lalu dikembalikan ke website Anda untuk ditampilkan kepada pelanggan.
          </p>
        </div>
      </div>

      {/* API Status & Environment */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-slate-500">Environment</p>
            <div className="mt-2">
              <StatusBadge status={provider.environment} />
            </div>
            <p className="mt-1 text-xs text-slate-500">Default aman: Sandbox</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-slate-500">Status Payment Provider</p>
            <div className="mt-2">
              <StatusBadge status={provider.paymentConfigured ? "active" : "PENDING"} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {provider.paymentProvider} ({provider.paymentConfigured ? "Terhubung" : "Belum dikonfigurasi"})
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-slate-500">Webhook Otomatis</p>
            <p className="mt-2 text-sm font-semibold text-slate-900">
              Terkonfigurasi Terpusat
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Atur sekali di Webhook Settings (bukan per transaksi)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Action Links */}
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href="/dashboard/api-settings">
            <KeyRound className="h-4 w-4" />
            Kelola API Key
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/dashboard/webhooks">
            <Webhook className="h-4 w-4" />
            Pengaturan Webhook
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/dashboard/transactions">
            Lihat Riwayat Transaksi
          </Link>
        </Button>
      </div>

      {/* Main Endpoints */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Server className="h-5 w-5 text-indigo-900" />
            Endpoint Utama QRIS Dinamis
          </CardTitle>
          <CardDescription>
            Semua request wajib menggunakan header autentikasi server-side (`X-API-Key`, `X-Timestamp`, `X-Nonce`, `X-Signature`, dan `Idempotency-Key`).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <span className="rounded bg-indigo-900 px-2 py-0.5 font-mono text-xs font-bold text-white">POST</span>
            <code className="font-mono text-xs font-semibold text-slate-900">/api/v1/payments/create</code>
            <span className="text-xs text-slate-600">— Meminta QRIS dinamis ke provider berdasarkan nominal dari website merchant</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <span className="rounded bg-emerald-700 px-2 py-0.5 font-mono text-xs font-bold text-white">GET</span>
            <code className="font-mono text-xs font-semibold text-slate-900">/api/v1/payments/{"{transaction_id}"}</code>
            <span className="text-xs text-slate-600">— Memeriksa status pembayaran transaksi</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <span className="rounded bg-amber-700 px-2 py-0.5 font-mono text-xs font-bold text-white">POST</span>
            <code className="font-mono text-xs font-semibold text-slate-900">/api/v1/webhooks/payment-provider</code>
            <span className="text-xs text-slate-600">— Endpoint callback resmi dari payment provider ke NusaPay</span>
          </div>
        </CardContent>
      </Card>

      {/* Request & Response Format */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Format Request (POST /api/v1/payments/create)</CardTitle>
            <CardDescription>Dikirim oleh backend website merchant</CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs text-indigo-100">
              {REQUEST_EXAMPLE}
            </pre>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Format Response API NusaPay</CardTitle>
            <CardDescription>Website merchant menampilkan QRIS ke pelanggan</CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs text-emerald-100">
              {RESPONSE_EXAMPLE}
            </pre>
          </CardContent>
        </Card>
      </div>

      {/* Node.js Integration Documentation */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Code2 className="h-5 w-5 text-indigo-900" />
            Contoh Integrasi JavaScript / Node.js
          </CardTitle>
          <CardDescription>
            Jangan pernah menaruh API Secret di browser/frontend. Lakukan semua pemanggilan API dari server backend merchant Anda.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-relaxed text-indigo-100">
            {NODE_EXAMPLE}
          </pre>
        </CardContent>
      </Card>

      {/* Webhook Security Summary */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-5 w-5 text-emerald-700" />
            Alur Verifikasi Pembayaran & Webhook Otomatis
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
            <li>Pelanggan checkout di website merchant (nominal ditentukan merchant).</li>
            <li>Backend merchant memanggil <code>POST /api/v1/payments/create</code>.</li>
            <li>NusaPay meneruskan permintaan ke payment provider dan mengembalikan <code>qr_string</code> / <code>qr_image_url</code>.</li>
            <li>Setelah pelanggan membayar, provider mengirim callback ke <code>POST /api/v1/webhooks/payment-provider</code>.</li>
            <li>NusaPay memverifikasi signature, reference, nominal, dan idempotency sebelum memperbarui status menjadi <strong>PAID</strong>.</li>
            <li>NusaPay otomatis mengirim webhook bertanda tangan HMAC (<code>X-NusaPay-Signature</code>) ke endpoint yang Anda daftarkan di <strong>Webhook Settings</strong>.</li>
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
