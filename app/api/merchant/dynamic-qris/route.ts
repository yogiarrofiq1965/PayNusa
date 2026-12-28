import { NextResponse } from "next/server";

/**
 * Manual dynamic QRIS creation from the dashboard is intentionally disabled.
 * Dynamic QRIS MUST be requested server-to-server from the merchant's own
 * website using POST /api/v1/payments/create with a valid Merchant API Key.
 */
export async function GET() {
  return NextResponse.json({
    success: true,
    mode: "api_only",
    message:
      "QRIS Dinamis dikelola melalui API server-to-server. Gunakan POST /api/v1/payments/create dari backend website merchant Anda.",
    endpoints: {
      create: "POST /api/v1/payments/create",
      status: "GET /api/v1/payments/{transaction_id}",
      provider_webhook: "POST /api/v1/webhooks/payment-provider",
    },
  });
}

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error:
        "Pembuatan QRIS Dinamis manual melalui dashboard telah dinonaktifkan. Kirim nominal dan order_id langsung dari backend website merchant ke POST /api/v1/payments/create menggunakan API Key.",
    },
    { status: 403 }
  );
}

export async function PATCH() {
  return NextResponse.json(
    {
      success: false,
      error: "Gunakan halaman Webhook Settings untuk pengelolaan retry webhook merchant.",
    },
    { status: 403 }
  );
}
