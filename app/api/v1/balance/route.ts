import { NextResponse } from "next/server";
import { authenticateApiV1Request } from "@/lib/auth/api-key";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const auth = await authenticateApiV1Request(request, "", "balance:read");
  if (!auth.ok || !auth.merchantId) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status }
    );
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ success: false, error: "Database unavailable" }, { status: 503 });
  }

  const { data } = await admin
    .from("balances")
    .select("currency, pending_balance, available_balance, settlement_balance, withdrawable_balance, held_balance, updated_at")
    .eq("merchant_id", auth.merchantId)
    .maybeSingle();

  return NextResponse.json({
    success: true,
    data: data ?? {
      currency: "IDR",
      pending_balance: 0,
      available_balance: 0,
      settlement_balance: 0,
      withdrawable_balance: 0,
      held_balance: 0,
    },
  });
}
