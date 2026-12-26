import { Users, Store, ArrowLeftRight, DollarSign, Percent, Banknote } from "lucide-react";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { formatIDR } from "@/lib/utils";
import { StatCard } from "@/components/dashboard/stat-card";

export default async function AdminOverviewPage() {
  const admin = createAdminSupabaseClient();

  let totalUsers = 0;
  let totalMerchants = 0;
  let totalTxVolume = 0;
  let settlementFees = 0;
  let withdrawalFees = 0;
  let providerFees = 0;

  if (admin) {
    const [
      { count: uCount },
      { count: mCount },
      { data: txs },
      { data: fees },
    ] = await Promise.all([
      admin.from("profiles").select("*", { count: "exact", head: true }),
      admin.from("merchants").select("*", { count: "exact", head: true }),
      admin.from("transactions").select("amount, status"),
      admin.from("platform_fees").select("source_type, platform_fee_amount, provider_fee_amount"),
    ]);

    totalUsers = uCount || 0;
    totalMerchants = mCount || 0;

    for (const tx of txs || []) {
      if (tx.status === "PAID") totalTxVolume += Number(tx.amount || 0);
    }

    for (const f of fees || []) {
      if (f.source_type === "settlement") settlementFees += Number(f.platform_fee_amount || 0);
      if (f.source_type === "withdrawal") withdrawalFees += Number(f.platform_fee_amount || 0);
      providerFees += Number(f.provider_fee_amount || 0);
    }
  }

  const netRevenue = settlementFees + withdrawalFees;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Admin Dashboard
        </h1>
        <p className="text-sm text-slate-500">
          Pantau seluruh merchant, volume transaksi, dan laporan pendapatan internal platform.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard title="Total Users" value={String(totalUsers)} icon={Users} tone="indigo" />
        <StatCard title="Total Merchants" value={String(totalMerchants)} icon={Store} tone="indigo" />
        <StatCard title="Volume Transaksi PAID" value={formatIDR(totalTxVolume)} icon={ArrowLeftRight} tone="emerald" />
        <StatCard title="Biaya Settlement (1,5%)" value={formatIDR(settlementFees)} subtitle="Pendapatan internal" icon={Percent} tone="amber" />
        <StatCard title="Biaya Transfer (Rp1.500)" value={formatIDR(withdrawalFees)} subtitle="Pendapatan internal" icon={Banknote} tone="amber" />
        <StatCard title="Pendapatan Bersih Platform" value={formatIDR(netRevenue)} subtitle={`Total biaya provider: ${formatIDR(providerFees)}`} icon={DollarSign} tone="emerald" />
      </div>
    </div>
  );
}
