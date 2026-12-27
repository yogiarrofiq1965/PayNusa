import type {
  PaymentProviderAdapter,
  ProviderCreatePaymentResult,
  ProviderDisbursementInput,
  ProviderDisbursementResult,
  ProviderStatusResult,
  ProviderWebhookVerification,
} from "@/types/payment";
import { timingSafeEqualHex, sha256Hex } from "@/lib/security/crypto";

/**
 * Xendit Provider Adapter (Indonesia).
 * Uses Xendit's official REST API:
 * - Dynamic QRIS: POST https://api.xendit.co/qr_codes
 * - Payment Link / Invoice: POST https://api.xendit.co/v2/invoices
 * - Disbursement: POST https://api.xendit.co/disbursements
 * - Webhook verification: x-callback-token header
 */
export class XenditProviderAdapter implements PaymentProviderAdapter {
  readonly name = "xendit";
  readonly supportsDynamicQris = true;
  readonly supportsDisbursement = true;
  readonly supportsAutoSettlement = false;

  private readonly secretKey: string;
  private readonly webhookToken: string;
  private readonly baseUrl: string;

  constructor() {
    this.secretKey = process.env.PAYMENT_PROVIDER_SECRET_KEY || "";
    this.webhookToken = process.env.PAYMENT_PROVIDER_WEBHOOK_SECRET || "";
    this.baseUrl =
      process.env.PAYMENT_PROVIDER_BASE_URL || "https://api.xendit.co";
  }

  get isConfigured(): boolean {
    return Boolean(this.secretKey);
  }

  private getAuthHeader(): string {
    return `Basic ${Buffer.from(`${this.secretKey}:`).toString("base64")}`;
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
    callbackUrl?: string;
  }): Promise<ProviderCreatePaymentResult> {
    if (!this.isConfigured) {
      return {
        success: false,
        providerName: this.name,
        integrationReady: false,
        errorCode: "XENDIT_SECRET_MISSING",
        errorMessage: "PAYMENT_PROVIDER_SECRET_KEY untuk Xendit belum diisi.",
      };
    }

    const expiresAt = new Date(
      Date.now() + input.expiresInSeconds * 1000
    ).toISOString();

    try {
      if (input.paymentMethod === "QRIS") {
        const res = await fetch(`${this.baseUrl}/qr_codes`, {
          method: "POST",
          headers: {
            Authorization: this.getAuthHeader(),
            "Content-Type": "application/json",
            "api-version": "2022-07-31",
          },
          body: JSON.stringify({
            reference_id: input.referenceId,
            type: "DYNAMIC",
            currency: input.currency || "IDR",
            amount: input.amount,
            expires_at: expiresAt,
          }),
        });

        const data = (await res.json()) as Record<string, unknown>;
        if (!res.ok) {
          return {
            success: false,
            providerName: this.name,
            integrationReady: true,
            errorCode: String(data.error_code || res.status),
            errorMessage: String(data.message || "Gagal membuat QRIS Xendit"),
            rawResponse: data,
          };
        }

        return {
          success: true,
          providerName: this.name,
          providerReference: String(data.id || ""),
          qrisString: String(data.qr_string || ""),
          expiresAt: String(data.expires_at || expiresAt),
          rawResponse: data,
          integrationReady: true,
        };
      }

      // Payment link (Xendit Invoice)
      const res = await fetch(`${this.baseUrl}/v2/invoices`, {
        method: "POST",
        headers: {
          Authorization: this.getAuthHeader(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          external_id: input.referenceId,
          amount: input.amount,
          currency: input.currency || "IDR",
          description: input.description || `NusaPay ${input.referenceId}`,
          invoice_duration: input.expiresInSeconds,
          customer: input.customerEmail
            ? { given_names: input.customerName, email: input.customerEmail }
            : undefined,
        }),
      });

      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        return {
          success: false,
          providerName: this.name,
          integrationReady: true,
          errorCode: String(data.error_code || res.status),
          errorMessage: String(data.message || "Gagal membuat Invoice Xendit"),
          rawResponse: data,
        };
      }

      return {
        success: true,
        providerName: this.name,
        providerReference: String(data.id || ""),
        checkoutUrl: String(data.invoice_url || ""),
        expiresAt: String(data.expiry_date || expiresAt),
        rawResponse: data,
        integrationReady: true,
      };
    } catch (err) {
      return {
        success: false,
        providerName: this.name,
        integrationReady: true,
        errorCode: "XENDIT_NETWORK_ERROR",
        errorMessage: err instanceof Error ? err.message : "Network error",
      };
    }
  }

  async getPaymentStatus(providerReference: string): Promise<ProviderStatusResult> {
    if (!this.isConfigured) {
      return { success: false, errorMessage: "Xendit belum dikonfigurasi." };
    }
    try {
      const res = await fetch(
        `${this.baseUrl}/qr_codes/${encodeURIComponent(providerReference)}`,
        {
          headers: {
            Authorization: this.getAuthHeader(),
            "api-version": "2022-07-31",
          },
        }
      );
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        return { success: false, errorMessage: String(data.message || "Gagal cek status") };
      }
      const rawStatus = String(data.status || "").toUpperCase();
      const mapped =
        rawStatus === "SUCCEEDED" || rawStatus === "PAID" || rawStatus === "COMPLETED"
          ? "PAID"
          : rawStatus === "INACTIVE" || rawStatus === "EXPIRED"
            ? "EXPIRED"
            : "PENDING";
      return {
        success: true,
        status: mapped,
        providerReference,
        rawResponse: data,
      };
    } catch (err) {
      return {
        success: false,
        errorMessage: err instanceof Error ? err.message : "Network error",
      };
    }
  }

  async verifyWebhook(
    headers: Headers,
    rawBody: string
  ): Promise<ProviderWebhookVerification> {
    if (!this.webhookToken) {
      return {
        valid: false,
        reason: "PAYMENT_PROVIDER_WEBHOOK_SECRET belum dikonfigurasi.",
      };
    }

    const incomingToken = headers.get("x-callback-token") || "";
    const valid = timingSafeEqualHex(
      sha256Hex(incomingToken),
      sha256Hex(this.webhookToken)
    );

    if (!valid) {
      return { valid: false, reason: "Invalid x-callback-token signature." };
    }

    try {
      const payload = JSON.parse(rawBody) as Record<string, unknown>;
      const eventType = String(payload.event || payload.status || "payment.update");
      const dataObj = (payload.data as Record<string, unknown>) || payload;
      const statusRaw = String(dataObj.status || payload.status || "").toUpperCase();

      let mappedStatus: ProviderWebhookVerification["status"] = "PENDING";
      if (["SUCCEEDED", "PAID", "SETTLED", "COMPLETED"].includes(statusRaw)) {
        mappedStatus = eventType.includes("disbursement") ? "SUCCESS" : "PAID";
      } else if (["FAILED"].includes(statusRaw)) {
        mappedStatus = "FAILED";
      } else if (["EXPIRED"].includes(statusRaw)) {
        mappedStatus = "EXPIRED";
      }

      return {
        valid: true,
        eventId: String(payload.id || dataObj.id || `${eventType}-${Date.now()}`),
        eventType,
        referenceId: String(dataObj.reference_id || payload.external_id || ""),
        providerReference: String(dataObj.id || payload.id || ""),
        status: mappedStatus,
        amount: Number(dataObj.amount || payload.amount || 0),
        rawPayload: payload,
      };
    } catch {
      return { valid: false, reason: "Malformed JSON webhook body." };
    }
  }

  async createDisbursement(
    input: ProviderDisbursementInput
  ): Promise<ProviderDisbursementResult> {
    if (!this.isConfigured) {
      return {
        success: false,
        providerName: this.name,
        integrationReady: false,
        errorCode: "XENDIT_SECRET_MISSING",
        errorMessage: "PAYOUT_PROVIDER_SECRET_KEY / Xendit key belum diisi.",
      };
    }

    try {
      const res = await fetch(`${this.baseUrl}/disbursements`, {
        method: "POST",
        headers: {
          Authorization: this.getAuthHeader(),
          "Content-Type": "application/json",
          ...(input.idempotencyKey ? { "X-IDEMPOTENCY-KEY": input.idempotencyKey } : {}),
        },
        body: JSON.stringify({
          external_id: input.referenceId,
          amount: input.amount,
          bank_code: input.channelCode,
          account_holder_name: input.accountHolderName,
          account_number: input.accountNumber,
          description: input.description || `NusaPay Payout ${input.referenceId}`,
        }),
      });

      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        return {
          success: false,
          providerName: this.name,
          integrationReady: true,
          errorCode: String(data.error_code || res.status),
          errorMessage: String(data.message || "Disbursement gagal dikirim ke Xendit"),
          rawResponse: data,
        };
      }

      return {
        success: true,
        providerName: this.name,
        providerReference: String(data.id || ""),
        status: "PROCESSING",
        rawResponse: data,
        integrationReady: true,
      };
    } catch (err) {
      return {
        success: false,
        providerName: this.name,
        integrationReady: true,
        errorCode: "XENDIT_NETWORK_ERROR",
        errorMessage: err instanceof Error ? err.message : "Network error",
      };
    }
  }

  async getDisbursementStatus(providerReference: string) {
    if (!this.isConfigured) {
      return { success: false, errorMessage: "Xendit belum dikonfigurasi." };
    }
    const res = await fetch(
      `${this.baseUrl}/disbursements/${encodeURIComponent(providerReference)}`,
      { headers: { Authorization: this.getAuthHeader() } }
    );
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      return { success: false, errorMessage: String(data.message || "Error") };
    }
    return { success: true, status: String(data.status || ""), rawResponse: data };
  }

  async getSettlementStatus() {
    return {
      success: true,
      supported: false,
      message:
        "Xendit mengelola jadwal settlement acquirer tersendiri. NusaPay mencatat settlement internal setelah dana terkonfirmasi.",
    };
  }

  async refundPayment(input: { providerReference: string; amount: number; reason?: string }) {
    if (!this.isConfigured) {
      return { success: false, errorMessage: "Xendit belum dikonfigurasi." };
    }
    const res = await fetch(`${this.baseUrl}/refunds`, {
      method: "POST",
      headers: {
        Authorization: this.getAuthHeader(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        payment_request_id: input.providerReference,
        amount: input.amount,
        reason: input.reason || "REQUESTED_BY_CUSTOMER",
      }),
    });
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      return { success: false, errorMessage: String(data.message || "Refund gagal") };
    }
    return { success: true, refundReference: String(data.id || "") };
  }
}
