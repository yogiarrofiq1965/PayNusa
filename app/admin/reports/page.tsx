import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { formatIDR, formatWIB } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default async function AdminReportsPage() {
  const admin = createAdminSupabaseClient();
  const { data: fees } = admin
    ? await admin
        .from("platform_fees")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100)
    : { data: [] };

  const totalSettlementFee = (fees || [])
    .filter((f) => f.source_type === "settlement")
    .reduce((acc, f) => acc + Number(f.platform_fee_amount || 0), 0);

  const totalWithdrawalFee = (fees || [])
    .filter((f) => f.source_type === "withdrawal")
    .reduce((acc, f) => acc + Number(f.platform_fee_amount || 0), 0);

  const totalProviderFee = (fees || []).reduce(
    (acc, f) => acc + Number(f.provider_fee_amount || 0),
    0
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Laporan Pendapatan Platform (Internal)
        </h1>
        <p className="text-sm text-slate-500">
          Hanya dapat diakses oleh administrator. Merinci biaya settlement 1,5% dan biaya transfer Rp1.500.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-slate-500">Total Biaya Settlement (1,5%)</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-indigo-900">{formatIDR(totalSettlementFee)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-slate-500">Total Biaya Transfer (Rp1.500)</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-indigo-900">{formatIDR(totalWithdrawalFee)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-slate-500">Total Pendapatan Bersih Platform</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">
              {formatIDR(totalSettlementFee + totalWithdrawalFee)}
            </p>
            <p className="text-xs text-slate-500 mt-1">Biaya provider terpisah: {formatIDR(totalProviderFee)}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Riwayat Pendapatan</CardTitle>
          <CardDescription>Sumber dari tabel platform_fees (hanya admin).</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Sumber</th>
                  <th className="px-5 py-3">Reference</th>
                  <th className="px-5 py-3">Tanggal (WIB)</th>
                  <th className="px-5 py-3 text-right">Nilai Dasar</th>
                  <th className="px-5 py-3 text-right">Fee Provider</th>
                  <th className="px-5 py-3 text-right">Fee Platform</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(fees || []).length === 0 ? (
                  <tr><td colSpan={6} className="px-5 py-8 text-center text-slate-500">Belum ada pendapatan platform tercatat.</td></tr>
                ) : (
                  (fees || []).map((f) => (
                    <tr key={f.id}>
                      <td className="px-5 py-3 capitalize text-xs font-medium">{f.source_type}</td>
                      <td className="px-5 py-3 font-mono text-xs">{f.reference_id}</td>
                      <td className="px-5 py-3 text-xs text-slate-500">{formatWIB(f.created_at)}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{formatIDR(Number(f.gross_amount))}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{formatIDR(Number(f.provider_fee_amount))}</td>
                      <td className="px-5 py-3 text-right font-semibold tabular-nums text-emerald-700">{formatIDR(Number(f.platform_fee_amount))}</td>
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
