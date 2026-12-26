import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { formatIDR, formatWIB } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/dashboard/status-badge";

export default async function AdminSettlementsPage() {
  const admin = createAdminSupabaseClient();
  const { data: rows } = admin
    ? await admin
        .from("settlements")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100)
    : { data: [] };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Semua Settlement</h1>
      <Card>
        <CardHeader><CardTitle>Riwayat Settlement Platform</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Ref</th>
                  <th className="px-5 py-3">Tanggal (WIB)</th>
                  <th className="px-5 py-3 text-right">Kotor</th>
                  <th className="px-5 py-3 text-right">Biaya 1,5%</th>
                  <th className="px-5 py-3 text-right">Bersih</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(rows || []).length === 0 ? (
                  <tr><td colSpan={6} className="px-5 py-8 text-center text-slate-500">Belum ada settlement.</td></tr>
                ) : (
                  (rows || []).map((s) => (
                    <tr key={s.id}>
                      <td className="px-5 py-3 font-mono text-xs">{s.settlement_ref}</td>
                      <td className="px-5 py-3 text-xs text-slate-500">{formatWIB(s.created_at)}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{formatIDR(Number(s.gross_amount))}</td>
                      <td className="px-5 py-3 text-right tabular-nums text-amber-700">{formatIDR(Number(s.platform_fee_amount))}</td>
                      <td className="px-5 py-3 text-right tabular-nums text-emerald-700">{formatIDR(Number(s.net_amount))}</td>
                      <td className="px-5 py-3 text-right"><StatusBadge status={s.status} /></td>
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
