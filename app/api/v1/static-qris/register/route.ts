import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateApiV1Request } from "@/lib/auth/api-key";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const registerStaticSchema = z.object({
  display_name: z.string().min(2).max(80),
  store_name: z.string().min(2).max(80),
  image_url: z.string().url("URL gambar QRIS harus valid"),
  notes: z.string().max(300).optional(),
});

export async function POST(request: Request) {
  const rawBody = await request.text();
  const auth = await authenticateApiV1Request(request, rawBody, "payments:write");
  if (!auth.ok || !auth.merchantId) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = registerStaticSchema.safeParse(body);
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

  const { data, error } = await admin
    .from("uploaded_qris")
    .insert({
      merchant_id: auth.merchantId,
      display_name: parsed.data.display_name,
      store_name: parsed.data.store_name,
      qris_type: "uploaded_static",
      qris_category: "static",
      image_url: parsed.data.image_url,
      notes: parsed.data.notes || null,
      is_active: true,
    })
    .select("id, display_name, store_name, image_url, is_active, created_at")
    .single();

  if (error) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }

  return NextResponse.json({ success: true, data }, { status: 201 });
}
