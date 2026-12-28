import Link from "next/link";
import {
  Wallet,
  Clock,
  Lock,
  TrendingUp,
  ArrowUpRight,
  CalendarClock,
  Info,
  Download,
} from "lucide-react";
import { getAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { formatIDR, formatWIB } from "@/lib/utils";
import { StatCard } from "@/components/dashboard/stat-card";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function BalanceAndSettlementPage() {
  const ctx = await getAuthContext();
  const supabase = await createServerSupabaseClient();

  let pendingBalance = 0;
  let availableBalance = 0;
  let reservedBalance = 0;
  let totalPayment = 0;
  let totalWithdrawal = 0;
  let lastSettlement: { settlement_ref: string; net_amount: number; settled_at: string | null; created_at: string } | null = null;
  let ledgerRows: Array<{
    id: string;
    reference_id: string;
    transaction_type: string;
    debit: number;
    credit: number;
    description: string | null;
    created_at: string;
  }> = [];
  let settlements: Array<{
    id: string;
    settlement_ref: string;
    gross_amount: number;
    platform_fee_amount: number;
    net_amount: number;
    status: string;
    settled_at: string | null;
    created_at: string;
  }> = [];

  if (supabase && ctx?.merchant) {
    const merchantId = ctx.merchant.id;
    const [{ data: bal }, { data: txs }, { data: wds }, { data: stls }, { data: ledger }] =
      await Promise.all([
        supabase.from("balances").select("*").eq("merchant_id", merchantId).maybeSingle(),
        supabase.from("transactions").select("amount").eq("merchant_id", merchantId).eq("status", "PAID"),
        supabase.from("withdrawals").select("amount").eq("merchant_id", merchantId).eq("status", "SUCCESS"),
        supabase.from("settlements").select("*").eq("merchant_id", merchantId).order("created_at", { ascending: false }).limit(20),
        supabase.from("ledger_entries").select("id, reference_id, transaction_type, debit, credit, description, created_at").eq("merchant_id", merchantId).order("created_at", { ascending: false }).limit(30),
      ]);

    pendingBalance = Number(bal?.pending_balance || 0);
    availableBalance = Number(bal?.available_balance || 0);
    reservedBalance = Number(bal?.held_balance || 0);
    totalPayment = (txs || []).reduce((acc, t) => acc + Number(t.amount || 0), 0);
    totalWithdrawal = (wds || []).reduce((acc, w) => acc + Number(w.amount || 0), 0);
    settlements = stls || [];
    lastSettlement = settlements[0] || null;
    ledgerRows = ledger || [];
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Balance & Settlement
          </h1>
          <p className="text-sm text-slate-500">
            Pusat pencatatan saldo hak merchant berbasis double-entry ledger dan daily settlement (00:00 WIB).
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href="/dashboard/payout-destinations">Tujuan Pencairan</Link>
          </Button>
          <Button asChild>
            <Link href="/dashboard/withdrawals">
              Ajukan Withdrawal
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-xs text-indigo-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <strong>Catatan Transparansi:</strong> Saldo pada dashboard merupakan catatan hak merchant berdasarkan transaksi terverifikasi di jurnal ledger, bukan rekening penampungan dana mandiri. Pencairan diproses melalui mitra pembayaran berizin.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          title="Available Balance"
          value={formatIDR(availableBalance)}
          subtitle="Siap diajukan pencairan"
          icon={Wallet}
          tone="emerald"
        />
        <StatCard
          title="Pending Balance"
          value={formatIDR(pendingBalance)}
          subtitle="Menunggu daily settlement"
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="Reserved Balance"
          value={formatIDR(reservedBalance)}
          subtitle="Dialokasikan untuk withdrawal aktif"
          icon={Lock}
          tone="default"
        />
        <StatCard
          title="Total Payment"
          value={formatIDR(totalPayment)}
          subtitle="Akumulasi transaksi PAID"
          icon={TrendingUp}
          tone="indigo"
        />
        <StatCard
          title="Total Withdrawal"
          value={formatIDR(totalWithdrawal)}
          subtitle="Pencairan berhasil"
          icon={Download}
          tone="indigo"
        />
        <StatCard
          title="Last Settlement"
          value={lastSettlement ? formatIDR(Number(lastSettlement.net_amount)) : "-"}
          subtitle={lastSettlement ? formatWIB(lastSettlement.settled_at || lastSettlement.created_at) : "Belum ada settlement"}
          icon={CalendarClock}
          tone="emerald"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Settlement History (Daily Settlement)</CardTitle>
          <CardDescription>Jadwal operasional: 00:00 WIB (17:00 UTC) • Timestamp disimpan UTC.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Settlement ID</th>
                  <th className="px-5 py-3">Tanggal (WIB)</th>
                  <th className="px-5 py-3 text-right">Gross</th>
                  <th className="px-5 py-3 text-right">Fee (1,5%)</th>
                  <th className="px-5 py-3 text-right">Net</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {settlements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                      Belum ada riwayat settlement harian.
                    </td>
                  </tr>
                ) : (
                  settlements.map((s) => (
                    <tr key={s.id}>
                      <td className="px-5 py-3 font-mono text-xs">{s.settlement_ref}</td>
                      <td className="px-5 py-3 text-xs text-slate-600">{formatWIB(s.settled_at || s.created_at)}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{formatIDR(Number(s.gross_amount))}</td>
                      <td className="px-5 py-3 text-right tabular-nums text-amber-700">{formatIDR(Number(s.platform_fee_amount))}</td>
                      <td className="px-5 py-3 text-right font-semibold tabular-nums text-emerald-700">{formatIDR(Number(s.net_amount))}</td>
                      <td className="px-5 py-3 text-right"><StatusBadge status={s.status} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Jurnal Double-Entry Ledger Terbaru</CardTitle>
          <CardDescription>Setiap perubahan saldo tercatat dengan pasangan debit & kredit yang tidak dapat diubah.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Reference</th>
                  <th className="px-5 py-3">Jenis</th>
                  <th className="px-5 py-3">Keterangan</th>
                  <th className="px-5 py-3 text-right">Debit</th>
                  <th className="px-5 py-3 text-right">Credit</th>
                  <th className="px-5 py-3">Waktu (WIB)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledgerRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                      Belum ada jurnal ledger tercatat.
                    </td>
                  </tr>
                ) : (
                  ledgerRows.map((row) => (
                    <tr key={row.id}>
                      <td className="px-5 py-2.5 font-mono text-xs">{row.reference_id}</td>
                      <td className="px-5 py-2.5 text-xs font-medium">{row.transaction_type}</td>
                      <td className="px-5 py-2.5 text-xs text-slate-600">{row.description || "-"}</td>
                      <td className="px-5 py-2.5 text-right tabular-nums text-rose-700">
                        {Number(row.debit) > 0 ? formatIDR(Number(row.debit)) : "-"}
                      </td>
                      <td className="px-5 py-2.5 text-right tabular-nums text-emerald-700">
                        {Number(row.credit) > 0 ? formatIDR(Number(row.credit)) : "-"}
                      </td>
                      <td className="px-5 py-2.5 text-xs text-slate-500">{formatWIB(row.created_at)}</td>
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
