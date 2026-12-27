import { NextResponse } from "next/server";
import { authenticateApiV1Request } from "@/lib/auth/api-key";
import { dispatchMerchantWebhook } from "@/lib/webhooks/dispatcher";

export async function POST(request: Request) {
  const auth = await authenticateApiV1Request(request, "", "payments:read");
  if (!auth.ok || !auth.merchantId) {
    return NextResponse.json(
      { success: false, error: auth.error },
      { status: auth.status }
    );
  }

  const result = await dispatchMerchantWebhook({
    merchantId: auth.merchantId,
    eventType: "payment.pending",
    data: {
      test: true,
      reference_id: "TEST-WEBHOOK-PING",
      amount: 10000,
      status: "PENDING",
      note: "Ini adalah event pengujian webhook dari NusaPay.",
    },
  });

  return NextResponse.json({
    success: true,
    ...result,
  });
}
