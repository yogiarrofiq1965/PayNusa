import { NextResponse } from "next/server";
import { authenticateApiV1Request } from "@/lib/auth/api-key";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ destination_id: string }> }
) {
  const { destination_id } = await context.params;
  const auth = await authenticateApiV1Request(request, "", "withdrawals:write");
  if (!auth.ok || !auth.merchantId) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ success: false, error: "Database unavailable" }, { status: 503 });
  }

  const { error } = await admin
    .from("payout_destinations")
    .delete()
    .eq("id", destination_id)
    .eq("merchant_id", auth.merchantId);

  if (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ success: true, message: "Tujuan pencairan dihapus." });
}
