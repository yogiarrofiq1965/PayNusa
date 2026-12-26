import { NextResponse } from "next/server";
import { authenticateApiV1Request } from "@/lib/auth/api-key";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const auth = await authenticateApiV1Request(request, "", "payments:read");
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

  const { data: tx } = await admin
    .from("transactions")
    .select("*")
    .eq("merchant_id", auth.merchantId)
    .or(`id.eq.${id},reference_id.eq.${id}`)
    .maybeSingle();

  if (!tx) {
    return NextResponse.json(
      { success: false, error: "Transaksi tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ success: true, data: tx });
}
