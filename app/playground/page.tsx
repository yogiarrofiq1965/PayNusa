"use client";

import { useState } from "react";
import Link from "next/link";
import { FlaskConical, ArrowLeft, Calculator, Webhook, Wallet } from "lucide-react";
import { calculateSettlement, calculateWithdrawal } from "@/lib/ledger/calculator";
import { formatIDR } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function NusaPayPlaygroundPage() {
  const [productName, setProductName] = useState("Paket Langganan Pro");
  const [price, setPrice] = useState("50000");
  const [qty, setQty] = useState("2");
  const [withdrawAmount, setWithdrawAmount] = useState("50000");

  const checkoutTotal = Math.max(0, (Number(price) || 0) * (Number(qty) || 0));
  const settlementPreview = calculateSettlement(checkoutTotal, 0, 1.5);
  const withdrawalPreview = calculateWithdrawal(Math.max(1000, Number(withdrawAmount) || 1000), 1500);

  const sampleWebhook = JSON.stringify(
    {
      label: "TEST_SANDBOX_ONLY",
      event: "payment.paid",
      merchant_id: "DEMO-MERCHANT-001",
      reference_id: "TXN-TEST-20261229-0001",
      product: productName,
      amount: checkoutTotal,
      payment_method: "QRIS_DINAMIS",
      payment_status: "PAID",
      note: "Contoh payload sandbox. Tidak mewakili pembayaran atau dana asli.",
    },
    null,
    2
  );

  return (
    <div className="min-h-screen bg-[#f5f7fb] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
              <FlaskConical className="h-3.5 w-3.5" />
              TEST / SANDBOX ONLY — TIDAK MEMPROSES UANG ASLI
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              NusaPay Playground
            </h1>
            <p className="text-sm text-slate-600">
              Lingkungan simulasi terpisah untuk menguji kalkulasi checkout, settlement harian (1,5%), pencairan (Rp1.500), dan format payload webhook.
            </p>
          </div>
          <Button variant="outline" asChild>
            <Link href="/dashboard">
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Dashboard
            </Link>
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calculator className="h-5 w-5 text-indigo-900" />
                Demo Checkout & Settlement Simulator
              </CardTitle>
              <CardDescription>Data simulasi berlabel TEST — terpisah dari database produksi.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Nama Produk (Demo)</Label>
                <Input value={productName} onChange={(e) => setProductName(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Harga Satuan (IDR)</Label>
                  <Input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Quantity</Label>
                  <Input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Checkout (Pending)</span>
                  <span className="font-semibold tabular-nums">{formatIDR(checkoutTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Biaya Settlement Platform (1,5%)</span>
                  <span className="tabular-nums text-amber-700">− {formatIDR(settlementPreview.platformFeeAmount)}</span>
                </div>
                <div className="border-t border-slate-200 pt-2 flex justify-between font-bold text-slate-900">
                  <span>Available Balance (Simulasi)</span>
                  <span className="tabular-nums text-emerald-700">{formatIDR(settlementPreview.netSettlementAmount)}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wallet className="h-5 w-5 text-indigo-900" />
                Simulasi Manual Withdrawal
              </CardTitle>
              <CardDescription>Hanya menampilkan perhitungan biaya & reservasi saldo.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Nominal Penarikan (IDR)</Label>
                <Input
                  type="number"
                  min={10000}
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">Nominal Payout</span>
                  <span className="font-medium tabular-nums">{formatIDR(withdrawalPreview.requestedAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Biaya Transfer Platform</span>
                  <span className="tabular-nums text-amber-700">{formatIDR(withdrawalPreview.feeAmount)}</span>
                </div>
                <div className="border-t border-slate-200 pt-2 flex justify-between font-bold text-slate-900">
                  <span>Reserved Balance</span>
                  <span className="tabular-nums text-indigo-900">{formatIDR(withdrawalPreview.totalDebited)}</span>
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Tidak ada instruksi payout sungguhan yang dikirim dari halaman Playground ini.
              </p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Webhook className="h-5 w-5 text-indigo-900" />
              Contoh Payload Webhook (TEST)
            </CardTitle>
            <CardDescription>Struktur JSON yang dikirim backend setelah pembayaran terverifikasi provider resmi.</CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs text-indigo-100">
              {sampleWebhook}
            </pre>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
