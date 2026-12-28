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

  const url = new URL(request.url);
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 50)));

  const { data, error } = await admin
    .from("ledger_entries")
    .select("id, reference_id, debit, credit, amount, currency, transaction_type, status, description, created_at")
    .eq("merchant_id", auth.merchantId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, count: data?.length ?? 0, data: data ?? [] });
}
