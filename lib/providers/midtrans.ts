import crypto from "crypto";
import type {
  PaymentProviderAdapter,
  ProviderCreatePaymentResult,
  ProviderDisbursementInput,
  ProviderDisbursementResult,
  ProviderStatusResult,
  ProviderWebhookVerification,
} from "@/types/payment";
import { timingSafeEqualHex } from "@/lib/security/crypto";

/**
 * Midtrans Provider Adapter (Indonesia).
 * Supports Dynamic QRIS (Core API) & official SHA-512 webhook signature check.
 */
export class MidtransProviderAdapter implements PaymentProviderAdapter {
  readonly name = "midtrans";
  readonly supportsDynamicQris = true;
  readonly supportsDisbursement = false;
  readonly supportsAutoSettlement = false;

  private readonly serverKey: string;
  private readonly baseUrl: string;

  constructor() {
    this.serverKey = process.env.PAYMENT_PROVIDER_SECRET_KEY || "";
    const isProd = process.env.PAYMENT_ENV === "production";
    this.baseUrl =
      process.env.PAYMENT_PROVIDER_BASE_URL ||
      (isProd
        ? "https://api.midtrans.com"
        : "https://api.sandbox.midtrans.com");
  }

  get isConfigured(): boolean {
    return Boolean(this.serverKey);
  }

  private getAuthHeader(): string {
    return `Basic ${Buffer.from(`${this.serverKey}:`).toString("base64")}`;
  }

  async createPayment(input: {
    referenceId: string;
    amount: number;
    currency: string;
    customerName?: string;
    customerEmail?: string;
    description?: string;
    paymentMethod: string;
    expiresInSeconds: number;
  }): Promise<ProviderCreatePaymentResult> {
    if (!this.isConfigured) {
      return {
        success: false,
        providerName: this.name,
        integrationReady: false,
        errorCode: "MIDTRANS_KEY_MISSING",
        errorMessage: "PAYMENT_PROVIDER_SECRET_KEY untuk Midtrans belum diisi.",
      };
    }

    try {
      const res = await fetch(`${this.baseUrl}/v2/charge`, {
        method: "POST",
        headers: {
          Authorization: this.getAuthHeader(),
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          payment_type: "qris",
          transaction_details: {
            order_id: input.referenceId,
            gross_amount: input.amount,
          },
          customer_details: input.customerEmail
            ? { first_name: input.customerName, email: input.customerEmail }
            : undefined,
        }),
      });

      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok || String(data.status_code || "").startsWith("4")) {
        return {
          success: false,
          providerName: this.name,
          integrationReady: true,
          errorCode: String(data.status_code || res.status),
          errorMessage: String(data.status_message || "Gagal membuat QRIS Midtrans"),
          rawResponse: data,
        };
      }

      const actions = Array.isArray(data.actions)
        ? (data.actions as Array<{ name: string; url: string }>)
        : [];
      const qrAction = actions.find((a) => a.name === "generate-qr-code");

      return {
        success: true,
        providerName: this.name,
        providerReference: String(data.transaction_id || ""),
        qrisString: String(data.qr_string || ""),
        qrisImageUrl: qrAction?.url,
        expiresAt: new Date(Date.now() + input.expiresInSeconds * 1000).toISOString(),
        rawResponse: data,
        integrationReady: true,
      };
    } catch (err) {
      return {
        success: false,
        providerName: this.name,
        integrationReady: true,
        errorCode: "MIDTRANS_NETWORK_ERROR",
        errorMessage: err instanceof Error ? err.message : "Network error",
      };
    }
  }

  async getPaymentStatus(providerReference: string): Promise<ProviderStatusResult> {
    if (!this.isConfigured) {
      return { success: false, errorMessage: "Midtrans belum dikonfigurasi." };
    }
    const res = await fetch(
      `${this.baseUrl}/v2/${encodeURIComponent(providerReference)}/status`,
      { headers: { Authorization: this.getAuthHeader() } }
    );
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      return { success: false, errorMessage: String(data.status_message || "Error") };
    }
    const txStatus = String(data.transaction_status || "").toLowerCase();
    const mapped =
      txStatus === "settlement" || txStatus === "capture"
        ? "PAID"
        : txStatus === "expire"
          ? "EXPIRED"
          : txStatus === "deny" || txStatus === "cancel"
            ? "FAILED"
            : "PENDING";
    return { success: true, status: mapped, providerReference, rawResponse: data };
  }

  async verifyWebhook(
    _headers: Headers,
    rawBody: string
  ): Promise<ProviderWebhookVerification> {
    if (!this.isConfigured) {
      return { valid: false, reason: "Midtrans Server Key belum dikonfigurasi." };
    }
    try {
      const payload = JSON.parse(rawBody) as Record<string, unknown>;
      const orderId = String(payload.order_id || "");
      const statusCode = String(payload.status_code || "");
      const grossAmount = String(payload.gross_amount || "");
      const signatureKey = String(payload.signature_key || "");

      const expected = crypto
        .createHash("sha512")
        .update(`${orderId}${statusCode}${grossAmount}${this.serverKey}`)
        .digest("hex");

      if (!timingSafeEqualHex(signatureKey, expected)) {
        return { valid: false, reason: "Invalid Midtrans SHA-512 signature." };
      }

      const txStatus = String(payload.transaction_status || "").toLowerCase();
      const mapped =
        txStatus === "settlement" || txStatus === "capture"
          ? "PAID"
          : txStatus === "expire"
            ? "EXPIRED"
            : txStatus === "deny" || txStatus === "cancel" || txStatus === "failure"
              ? "FAILED"
              : "PENDING";

      return {
        valid: true,
        eventId: `${payload.transaction_id || orderId}-${txStatus}`,
        eventType: `payment.${mapped.toLowerCase()}`,
        referenceId: orderId,
        providerReference: String(payload.transaction_id || ""),
        status: mapped,
        amount: Math.round(Number(grossAmount || 0)),
        rawPayload: payload,
      };
    } catch {
      return { valid: false, reason: "Invalid JSON webhook payload." };
    }
  }

  async createDisbursement(
    _input: ProviderDisbursementInput
  ): Promise<ProviderDisbursementResult> {
    return {
      success: false,
      providerName: this.name,
      integrationReady: false,
      errorCode: "DISBURSEMENT_NOT_SUPPORTED",
      errorMessage:
        "Adapter Midtrans Core API tidak menyediakan disbursement langsung. Gunakan Xendit atau provider Iris yang terpisah.",
    };
  }

  async getDisbursementStatus() {
    return {
      success: false,
      errorMessage: "Disbursement tidak didukung oleh adapter Midtrans ini.",
    };
  }

  async getSettlementStatus() {
    return {
      success: true,
      supported: false,
      message: "Settlement mengikuti siklus acquirer Midtrans.",
    };
  }

  async refundPayment(input: { providerReference: string; amount: number; reason?: string }) {
    if (!this.isConfigured) {
      return { success: false, errorMessage: "Midtrans belum dikonfigurasi." };
    }
    const res = await fetch(
      `${this.baseUrl}/v2/${encodeURIComponent(input.providerReference)}/refund`,
      {
        method: "POST",
        headers: {
          Authorization: this.getAuthHeader(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: input.amount,
          reason: input.reason || "Customer refund",
        }),
      }
    );
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      return { success: false, errorMessage: String(data.status_message || "Refund gagal") };
    }
    return { success: true, refundReference: String(data.refund_key || "") };
  }
}
