import { CalendarClock, Info } from "lucide-react";
import { getAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { calculateSettlement, getNextSettlementTimeUTC } from "@/lib/ledger/calculator";
import { formatIDR, formatWIB } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/dashboard/status-badge";

export default async function SettlementPage() {
  const ctx = await getAuthContext();
  const supabase = await createServerSupabaseClient();

  let schedule: "realtime" | "hourly_1" | "hourly_6" | "hourly_12" | "daily" | "custom" = "daily";
  let pendingSettlement = 0;
  let providerFees = 0;
  let settlements: Array<{
    id: string;
    settlement_ref: string;
    gross_amount: number;
    provider_fee_amount: number;
    platform_fee_amount: number;
    net_amount: number;
    status: string;
    settled_at: string | null;
    created_at: string;
  }> = [];

  if (supabase && ctx?.merchant) {
    const [{ data: ms }, { data: unsettled }, { data: stls }] = await Promise.all([
      supabase
        .from("merchant_settings")
        .select("settlement_schedule")
        .eq("merchant_id", ctx.merchant.id)
        .maybeSingle(),
      supabase
        .from("transactions")
        .select("amount, provider_fee")
        .eq("merchant_id", ctx.merchant.id)
        .eq("status", "PAID")
        .is("settled_at", null),
      supabase
        .from("settlements")
        .select("*")
        .eq("merchant_id", ctx.merchant.id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    if (ms?.settlement_schedule) schedule = ms.settlement_schedule;
    for (const tx of unsettled || []) {
      pendingSettlement += Number(tx.amount || 0);
      providerFees += Number(tx.provider_fee || 0);
    }
    settlements = stls || [];
  }

  const preview = calculateSettlement(pendingSettlement, providerFees, 1.5);
  const example = calculateSettlement(100000, 0, 1.5);
  const nextRun = getNextSettlementTimeUTC(schedule);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Settlement (WIB)
        </h1>
        <p className="text-sm text-slate-500">
          Jadwal settlement otomatis dalam zona waktu Asia/Jakarta dengan biaya layanan platform transparan 1,5%.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-slate-500">Jadwal Aktif</p>
            <p className="mt-1 text-lg font-bold capitalize text-slate-900">
              {schedule.replace("_", " ")}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Berikutnya: {formatWIB(nextRun)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-slate-500">Akan Diselesaikan</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">
              {formatIDR(preview.grossAmount)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Biaya provider: {formatIDR(preview.providerFeeAmount)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-slate-500">Biaya Platform (1,5%)</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-amber-700">
              {formatIDR(preview.platformFeeAmount)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Dihitung dari dana hak merchant</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-medium text-slate-500">Bersih Diterima</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">
              {formatIDR(preview.netSettlementAmount)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Masuk ke saldo tersedia</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-xs text-indigo-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="space-y-1">
          <p className="font-semibold">Rumus Biaya Settlement Transparan</p>
          <p>
            Settlement Fee = 1,5% × Dana Hak Merchant. Contoh: Settlement {formatIDR(example.grossAmount)} − Biaya Platform {formatIDR(example.platformFeeAmount)} = <strong>{formatIDR(example.netSettlementAmount)}</strong> diterima merchant. Biaya provider dicatat terpisah agar tidak dihitung ganda.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-indigo-900" />
            Riwayat Settlement
          </CardTitle>
          <CardDescription>Semua timestamp disimpan UTC dan ditampilkan dalam WIB.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Ref</th>
                  <th className="px-5 py-3">Tanggal (WIB)</th>
                  <th className="px-5 py-3 text-right">Kotor</th>
                  <th className="px-5 py-3 text-right">Biaya Provider</th>
                  <th className="px-5 py-3 text-right">Biaya 1,5%</th>
                  <th className="px-5 py-3 text-right">Diterima</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {settlements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                      Belum ada riwayat settlement.
                    </td>
                  </tr>
                ) : (
                  settlements.map((s) => (
                    <tr key={s.id}>
                      <td className="px-5 py-3 font-mono text-xs">{s.settlement_ref}</td>
                      <td className="px-5 py-3 text-xs text-slate-600">{formatWIB(s.settled_at || s.created_at)}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{formatIDR(Number(s.gross_amount))}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{formatIDR(Number(s.provider_fee_amount))}</td>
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
    </div>
  );
}
