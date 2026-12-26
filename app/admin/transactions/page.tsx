import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { formatIDR, formatWIB } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/dashboard/status-badge";

export default async function AdminTransactionsPage() {
  const admin = createAdminSupabaseClient();
  const { data: txs } = admin
    ? await admin
        .from("transactions")
        .select("id, reference_id, amount, payment_method, provider_name, status, created_at")
        .order("created_at", { ascending: false })
        .limit(100)
    : { data: [] };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Semua Transaksi</h1>
      <Card>
        <CardHeader><CardTitle>Monitoring Transaksi Lintas Merchant</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Reference</th>
                  <th className="px-5 py-3">Tanggal (WIB)</th>
                  <th className="px-5 py-3">Metode</th>
                  <th className="px-5 py-3">Provider</th>
                  <th className="px-5 py-3 text-right">Nominal</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(txs || []).length === 0 ? (
                  <tr><td colSpan={6} className="px-5 py-8 text-center text-slate-500">Belum ada transaksi.</td></tr>
                ) : (
                  (txs || []).map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-5 py-3 font-mono text-xs">{tx.reference_id}</td>
                      <td className="px-5 py-3 text-xs text-slate-500">{formatWIB(tx.created_at)}</td>
                      <td className="px-5 py-3 text-xs">{tx.payment_method}</td>
                      <td className="px-5 py-3 text-xs">{tx.provider_name}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{formatIDR(Number(tx.amount))}</td>
                      <td className="px-5 py-3 text-right"><StatusBadge status={tx.status} /></td>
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
