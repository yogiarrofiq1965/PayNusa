import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateApiV1Request } from "@/lib/auth/api-key";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { maskAccountNumber, getPayoutProviderV2 } from "@/lib/providers/payout-adapter";

const createDestSchema = z.object({
  method_type: z.enum(["bank_transfer", "ewallet"]),
  channel_code: z.string().min(2).max(20),
  channel_name: z.string().min(2).max(80),
  account_number: z.string().regex(/^\d{6,24}$/, "Nomor rekening / e-wallet harus 6-24 digit angka"),
  account_holder_name: z.string().min(2).max(120),
});

export async function GET(request: Request) {
  const auth = await authenticateApiV1Request(request, "", "balance:read");
  if (!auth.ok || !auth.merchantId) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ success: false, error: "Database unavailable" }, { status: 503 });
  }

  const { data, error } = await admin
    .from("payout_destinations")
    .select("id, method_type, channel_code, channel_name, masked_account_number, account_holder_name, is_verified, verification_status, is_default, created_at")
    .eq("merchant_id", auth.merchantId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, data: data ?? [] });
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const auth = await authenticateApiV1Request(request, rawBody, "withdrawals:write");
  if (!auth.ok || !auth.merchantId) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = createDestSchema.safeParse(parsedBody);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "Validasi gagal", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({ success: false, error: "Database unavailable" }, { status: 503 });
  }

  const payoutAdapter = getPayoutProviderV2();
  const verification = await payoutAdapter.verifyDestination({
    destinationType: parsed.data.method_type,
    destinationCode: parsed.data.channel_code,
    accountNumber: parsed.data.account_number,
    accountHolderName: parsed.data.account_holder_name,
  });

  const masked = maskAccountNumber(parsed.data.account_number);
  const { data, error } = await admin
    .from("payout_destinations")
    .insert({
      merchant_id: auth.merchantId,
      method_type: parsed.data.method_type,
      channel_code: parsed.data.channel_code.toUpperCase(),
      channel_name: parsed.data.channel_name,
      account_number: parsed.data.account_number,
      masked_account_number: masked,
      account_holder_name: parsed.data.account_holder_name,
      is_verified: verification.verified,
      verification_status: verification.status,
      provider_validation_ref: verification.providerToken || null,
    })
    .select("id, method_type, channel_code, channel_name, masked_account_number, account_holder_name, verification_status, created_at")
    .single();

  if (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json(
    {
      success: true,
      verification_message: verification.message,
      data,
    },
    { status: 201 }
  );
}
