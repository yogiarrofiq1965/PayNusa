import { NextResponse } from "next/server";
import { authenticateApiV1Request } from "@/lib/auth/api-key";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const auth = await authenticateApiV1Request(request, "", "balance:read");
  if (!auth.ok || !auth.merchantId) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ success: false, error: "Database unavailable" }, { status: 503 });
  }

  const [{ data: bal }, { data: txs }, { data: wds }, { data: lastSettlement }] =
    await Promise.all([
      admin
        .from("balances")
        .select("currency, pending_balance, available_balance, held_balance, withdrawable_balance, updated_at")
        .eq("merchant_id", auth.merchantId)
        .maybeSingle(),
      admin
        .from("transactions")
        .select("amount, status")
        .eq("merchant_id", auth.merchantId)
        .eq("status", "PAID"),
      admin
        .from("withdrawals")
        .select("amount, status")
        .eq("merchant_id", auth.merchantId)
        .eq("status", "SUCCESS"),
      admin
        .from("settlements")
        .select("settlement_ref, net_amount, status, settled_at, created_at")
        .eq("merchant_id", auth.merchantId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  const totalPayment = (txs || []).reduce((acc, t) => acc + Number(t.amount || 0), 0);
  const totalWithdrawal = (wds || []).reduce((acc, w) => acc + Number(w.amount || 0), 0);

  return NextResponse.json({
    success: true,
    note: "Saldo adalah catatan hak merchant berdasarkan jurnal ledger terverifikasi, bukan rekening penampungan dana mandiri.",
    data: {
      currency: bal?.currency || "IDR",
      pending_balance: Number(bal?.pending_balance || 0),
      available_balance: Number(bal?.available_balance || 0),
      reserved_balance: Number(bal?.held_balance || 0),
      total_payment: totalPayment,
      total_withdrawal: totalWithdrawal,
      last_settlement: lastSettlement || null,
      updated_at: bal?.updated_at || null,
    },
  });
}
