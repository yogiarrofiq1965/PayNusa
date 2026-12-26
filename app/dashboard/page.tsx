import Link from "next/link";
import {
  Wallet,
  Clock,
  CheckCircle2,
  XCircle,
  TrendingUp,
  Percent,
  ArrowUpRight,
  AlertTriangle,
  Banknote,
} from "lucide-react";
import { getAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getProviderIntegrationSummary } from "@/lib/providers";
import { formatIDR, formatWIB } from "@/lib/utils";
import { StatCard } from "@/components/dashboard/stat-card";
import { StatusBadge } from "@/components/dashboard/status-badge";
import {
  TransactionCharts,
  type DailyChartPoint,
  type MethodChartPoint,
} from "@/components/charts/transaction-charts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function DashboardPage() {
  const ctx = await getAuthContext();
  const providerSummary = getProviderIntegrationSummary();
  const supabase = await createServerSupabaseClient();

  let pendingBalance = 0;
  let availableBalance = 0;
  let heldBalance = 0;
  let totalTxVolume = 0;
  let countPaid = 0;
  let countPending = 0;
  let countFailed = 0;
  let totalServiceFees = 0;
  let totalWithdrawn = 0;
  let recentTx: Array<{
    id: string;
    reference_id: string;
    created_at: string;
    customer_name: string | null;
    amount: number;
    payment_method: string;
    status: string;
  }> = [];
  const dailyMap = new Map<string, DailyChartPoint>();
  const methodMap = new Map<string, number>();

  if (supabase && ctx?.merchant) {
    const merchantId = ctx.merchant.id;

    const [{ data: balance }, { data: txs }, { data: wds }, { data: stls }] =
      await Promise.all([
        supabase
          .from("balances")
          .select("*")
          .eq("merchant_id", merchantId)
          .maybeSingle(),
        supabase
          .from("transactions")
          .select("*")
          .eq("merchant_id", merchantId)
          .order("created_at", { ascending: false })
          .limit(200),
        supabase
          .from("withdrawals")
          .select("amount, fee_amount, status, created_at")
          .eq("merchant_id", merchantId),
        supabase
          .from("settlements")
          .select("platform_fee_amount, status")
          .eq("merchant_id", merchantId),
      ]);

    pendingBalance = Number(balance?.pending_balance || 0);
    availableBalance = Number(balance?.available_balance || 0);
    heldBalance = Number(balance?.held_balance || 0);

    const txRows = txs || [];
    recentTx = txRows.slice(0, 8);

    for (const tx of txRows) {
      const amt = Number(tx.amount || 0);
      totalTxVolume += amt;
      if (tx.status === "PAID") {
        countPaid++;
        methodMap.set(tx.payment_method, (methodMap.get(tx.payment_method) || 0) + 1);
      } else if (tx.status === "PENDING") {
        countPending++;
      } else if (tx.status === "FAILED" || tx.status === "EXPIRED") {
        countFailed++;
      }

      const day = new Date(tx.created_at).toISOString().slice(0, 10);
      const pt = dailyMap.get(day) || { date: day, volume: 0, revenue: 0, withdrawals: 0 };
      pt.volume += amt;
      if (tx.status === "PAID") pt.revenue += amt;
      dailyMap.set(day, pt);
    }

    for (const wd of wds || []) {
      if (wd.status === "SUCCESS") {
        totalWithdrawn += Number(wd.amount || 0);
        totalServiceFees += Number(wd.fee_amount || 0);
      }
      const day = new Date(wd.created_at).toISOString().slice(0, 10);
      const pt = dailyMap.get(day) || { date: day, volume: 0, revenue: 0, withdrawals: 0 };
      if (wd.status === "SUCCESS") pt.withdrawals += Number(wd.amount || 0);
      dailyMap.set(day, pt);
    }

    for (const s of stls || []) {
      if (s.status === "COMPLETED") {
        totalServiceFees += Number(s.platform_fee_amount || 0);
      }
    }
  }

  const dailyData = Array.from(dailyMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const methodData: MethodChartPoint[] = Array.from(methodMap.entries()).map(
    ([name, value]) => ({ name, value })
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard Merchant
          </h1>
          <p className="text-sm text-slate-500">
            Ringkasan saldo ledger, transaksi, dan aktivitas terbaru secara real-time.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button variant="outline" asChild>
            <Link href="/dashboard/qris">Kelola QRIS</Link>
          </Button>
          <Button asChild>
            <Link href="/dashboard/withdrawals">
              Tarik Dana
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>

      {!providerSummary.paymentConfigured && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              Integrasi Payment Provider Belum Aktif (Mode Sandbox)
            </p>
            <p className="mt-0.5 text-xs text-amber-800">
              Platform tidak membuat transaksi palsu. Tambahkan kredensial provider resmi (Xendit / Midtrans) di environment variables untuk mengaktifkan QRIS dinamis, webhook otomatis, dan pencairan dana sungguhan.
            </p>
          </div>
        </div>
      )}

      {/* 8 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Saldo Transaksi"
          value={formatIDR(totalTxVolume)}
          subtitle="Akumulasi nilai transaksi"
          icon={TrendingUp}
          tone="indigo"
        />
        <StatCard
          title="Saldo Tersedia"
          value={formatIDR(availableBalance)}
          subtitle="Siap untuk pencairan"
          icon={Wallet}
          tone="emerald"
        />
        <StatCard
          title="Saldo Tertahan / Pending"
          value={formatIDR(pendingBalance + heldBalance)}
          subtitle={`Pending ${formatIDR(pendingBalance)} • Hold ${formatIDR(heldBalance)}`}
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="Total Pencairan"
          value={formatIDR(totalWithdrawn)}
          subtitle="Disbursement berhasil"
          icon={Banknote}
          tone="indigo"
        />
        <StatCard
          title="Transaksi Berhasil"
          value={String(countPaid)}
          subtitle="Status PAID terverifikasi"
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Transaksi Pending"
          value={String(countPending)}
          subtitle="Menunggu pembayaran"
          icon={Clock}
          tone="amber"
        />
        <StatCard
          title="Transaksi Gagal"
          value={String(countFailed)}
          subtitle="FAILED / EXPIRED"
          icon={XCircle}
          tone="rose"
        />
        <StatCard
          title="Total Biaya Layanan"
          value={formatIDR(totalServiceFees)}
          subtitle="Settlement 1,5% + Withdraw Rp1.500"
          icon={Percent}
          tone="default"
        />
      </div>

      {/* Charts */}
      <TransactionCharts dailyData={dailyData} methodData={methodData} />

      {/* Recent Transactions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Aktivitas Transaksi Terbaru</CardTitle>
            <CardDescription>
              Diambil langsung dari tabel transactions Supabase
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/transactions">Lihat Semua</Link>
          </Button>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3 pr-4">ID Transaksi</th>
                  <th className="py-3 pr-4">Tanggal (WIB)</th>
                  <th className="py-3 pr-4">Pelanggan</th>
                  <th className="py-3 pr-4">Metode</th>
                  <th className="py-3 pr-4 text-right">Nominal</th>
                  <th className="py-3 pl-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentTx.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                      Belum ada transaksi tercatat. Buat payment request melalui halaman Transaksi atau REST API v1.
                    </td>
                  </tr>
                ) : (
                  recentTx.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-mono text-xs font-medium text-indigo-900">
                        {tx.reference_id}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        {formatWIB(tx.created_at)}
                      </td>
                      <td className="py-3 pr-4 text-slate-700">
                        {tx.customer_name || "-"}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        {tx.payment_method}
                      </td>
                      <td className="py-3 pr-4 text-right font-medium tabular-nums">
                        {formatIDR(Number(tx.amount))}
                      </td>
                      <td className="py-3 pl-4 text-right">
                        <StatusBadge status={tx.status} />
                      </td>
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
