import { NextResponse } from "next/server";
import { getAuthContext, writeAuditLog } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { setPinSchema } from "@/lib/validations/schemas";
import { hashTransactionPin, verifyTransactionPin } from "@/lib/security/pin";

export async function POST(request: Request) {
  const ctx = await getAuthContext();
  if (!ctx) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = setPinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: "Validasi PIN gagal.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();
  if (!supabase || !admin) {
    return NextResponse.json({ success: false, error: "Database unavailable" }, { status: 503 });
  }

  // Additional authentication: verify user's account password before setting/changing PIN
  const { error: pwErr } = await supabase.auth.signInWithPassword({
    email: ctx.email,
    password: parsed.data.currentPassword,
  });

  if (pwErr) {
    return NextResponse.json(
      { success: false, error: "Password akun saat ini tidak valid." },
      { status: 403 }
    );
  }

  const { data: prof } = await admin
    .from("profiles")
    .select("transaction_pin_hash")
    .eq("id", ctx.userId)
    .maybeSingle();

  if (prof?.transaction_pin_hash) {
    if (!parsed.data.currentPin) {
      return NextResponse.json(
        { success: false, error: "Masukkan PIN lama untuk mengubah PIN." },
        { status: 400 }
      );
    }
    const oldOk = await verifyTransactionPin(
      parsed.data.currentPin,
      prof.transaction_pin_hash
    );
    if (!oldOk) {
      return NextResponse.json(
        { success: false, error: "PIN lama tidak cocok." },
        { status: 403 }
      );
    }
  }

  const newHash = await hashTransactionPin(parsed.data.newPin);
  await admin
    .from("profiles")
    .update({
      transaction_pin_hash: newHash,
      pin_failed_attempts: 0,
      pin_locked_until: null,
      pin_updated_at: new Date().toISOString(),
    })
    .eq("id", ctx.userId);

  await writeAuditLog({
    actorId: ctx.userId,
    merchantId: ctx.merchant?.id,
    action: prof?.transaction_pin_hash ? "TRANSACTION_PIN_CHANGED" : "TRANSACTION_PIN_CREATED",
    resourceType: "profile",
    resourceId: ctx.userId,
  });

  return NextResponse.json({
    success: true,
    message: "PIN keamanan transaksi berhasil diperbarui.",
  });
}
