"use client";

import { useEffect, useState } from "react";
import { Loader2, AlertCircle, CheckCircle2, ShieldCheck } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { SUPPORTED_BANKS, SUPPORTED_EWALLETS } from "@/types/merchant";
import { calculateWithdrawal, DEFAULT_WITHDRAWAL_FEE_IDR } from "@/lib/ledger/calculator";
import { formatIDR, formatWIB } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/dashboard/status-badge";

interface WithdrawalRow {
  id: string;
  reference_id: string;
  channel_name: string;
  account_number: string;
  account_holder_name: string;
  amount: number;
  fee_amount: number;
  total_debited: number;
  status: string;
  created_at: string;
}

export default function WithdrawalsPage() {
  const [withdrawable, setWithdrawable] = useState(0);
  const [history, setHistory] = useState<WithdrawalRow[]>([]);
  const [methodType, setMethodType] = useState<"bank_transfer" | "ewallet">("bank_transfer");
  const [channelCode, setChannelCode] = useState("BCA");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [amount, setAmount] = useState("100000");
  const [timing, setTiming] = useState<"realtime" | "scheduled">("realtime");
  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const channels = methodType === "bank_transfer" ? SUPPORTED_BANKS : SUPPORTED_EWALLETS;
  const numericAmount = Math.max(0, Number(amount) || 0);
  const calc = numericAmount > 0 ? calculateWithdrawal(numericAmount, DEFAULT_WITHDRAWAL_FEE_IDR) : { requestedAmount: 0, feeAmount: DEFAULT_WITHDRAWAL_FEE_IDR, totalDebited: DEFAULT_WITHDRAWAL_FEE_IDR };

  async function loadData() {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const [{ data: bal }, { data: wds }] = await Promise.all([
      supabase.from("balances").select("withdrawable_balance").maybeSingle(),
      supabase.from("withdrawals").select("*").order("created_at", { ascending: false }).limit(50),
    ]);
    setWithdrawable(Number(bal?.withdrawable_balance || 0));
    setHistory((wds as WithdrawalRow[]) || []);
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    const selectedChannel = channels.find((c) => c.code === channelCode);

    try {
      const res = await fetch("/api/merchant/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Math.round(numericAmount),
          method_type: methodType,
          channel_code: channelCode,
          channel_name: selectedChannel?.name || channelCode,
          account_number: accountNumber,
          account_holder_name: accountHolderName,
          payout_timing: timing,
          pin,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Pengajuan pencairan gagal.");
      } else {
        setSuccessMsg(`Permintaan pencairan ${data.data.reference_id} sedang diproses.`);
        setPin("");
        loadData();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Withdraw / Pencairan Dana
        </h1>
        <p className="text-sm text-slate-500">
          Tarik saldo tersedia ke rekening bank atau e-wallet dengan biaya tetap Rp1.500 per pencairan berhasil.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Formulir Pencairan</CardTitle>
            <CardDescription>
              Saldo withdrawable saat ini: <strong className="text-slate-900 tabular-nums">{formatIDR(withdrawable)}</strong>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
              {successMsg && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Nominal Pencairan (IDR)</Label>
                  <Input
                    type="number"
                    min={10000}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Metode Pencairan</Label>
                  <select
                    value={methodType}
                    onChange={(e) => {
                      const val = e.target.value as "bank_transfer" | "ewallet";
                      setMethodType(val);
                      setChannelCode(val === "bank_transfer" ? "BCA" : "DANA");
                    }}
                    className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="ewallet">E-Wallet</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>{methodType === "bank_transfer" ? "Pilih Bank" : "Pilih E-Wallet"}</Label>
                  <select
                    value={channelCode}
                    onChange={(e) => setChannelCode(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    {channels.map((ch) => (
                      <option key={ch.code} value={ch.code}>{ch.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Nomor Rekening / E-Wallet</Label>
                  <Input
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
                    placeholder="Contoh: 1234567890"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Nama Pemilik Rekening</Label>
                  <Input
                    value={accountHolderName}
                    onChange={(e) => setAccountHolderName(e.target.value)}
                    placeholder="Sesuai buku tabungan / akun"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Waktu Pencairan</Label>
                  <select
                    value={timing}
                    onChange={(e) => setTiming(e.target.value as "realtime" | "scheduled")}
                    className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="realtime">Real-time (jika tersedia)</option>
                    <option value="scheduled">Terjadwal</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-indigo-800" />
                  PIN Keamanan Transaksi Platform (6 digit)
                </Label>
                <PasswordInput
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="••••••"
                  required
                />
                <p className="text-[11px] text-slate-500">
                  Jangan masukkan PIN ATM, mobile banking, atau OTP. Gunakan PIN khusus PayNusa.
                </p>
              </div>

              <Button type="submit" disabled={submitting} className="w-full sm:w-auto">
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Ajukan Pencairan Dana
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Rincian Biaya</CardTitle>
            <CardDescription>Konfirmasi sebelum Anda menyetujui</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">Nominal pencairan</span>
              <span className="font-medium tabular-nums">{formatIDR(calc.requestedAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Biaya transfer platform</span>
              <span className="font-medium tabular-nums">{formatIDR(calc.feeAmount)}</span>
            </div>
            <div className="border-t border-slate-200 pt-3 flex justify-between font-bold text-slate-900">
              <span>Total saldo dipotong</span>
              <span className="tabular-nums text-indigo-900">{formatIDR(calc.totalDebited)}</span>
            </div>
            <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
              Saldo akan ditahan sementara saat disbursement dikirim. Jika gagal, seluruh dana yang ditahan otomatis dikembalikan ke saldo tersedia.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Riwayat Pencairan</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Ref</th>
                  <th className="px-5 py-3">Tanggal (WIB)</th>
                  <th className="px-5 py-3">Tujuan</th>
                  <th className="px-5 py-3 text-right">Nominal</th>
                  <th className="px-5 py-3 text-right">Biaya</th>
                  <th className="px-5 py-3 text-right">Total Potong</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                      Belum ada riwayat pencairan.
                    </td>
                  </tr>
                ) : (
                  history.map((w) => (
                    <tr key={w.id}>
                      <td className="px-5 py-3 font-mono text-xs">{w.reference_id}</td>
                      <td className="px-5 py-3 text-xs text-slate-600">{formatWIB(w.created_at)}</td>
                      <td className="px-5 py-3 text-xs">
                        {w.channel_name} • {w.account_number} ({w.account_holder_name})
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums">{formatIDR(Number(w.amount))}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{formatIDR(Number(w.fee_amount))}</td>
                      <td className="px-5 py-3 text-right font-semibold tabular-nums">{formatIDR(Number(w.total_debited))}</td>
                      <td className="px-5 py-3 text-right"><StatusBadge status={w.status} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
