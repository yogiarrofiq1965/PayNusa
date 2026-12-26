import type {
  PaymentProviderAdapter,
  ProviderCreatePaymentResult,
  ProviderDisbursementInput,
  ProviderDisbursementResult,
  ProviderStatusResult,
  ProviderWebhookVerification,
} from "@/types/payment";

/**
 * Default safe adapter when no external payment provider credentials are set.
 * It NEVER fabricates successful payments or disbursements.
 */
export class UnconfiguredProviderAdapter implements PaymentProviderAdapter {
  readonly name = "unconfigured";
  readonly isConfigured = false;
  readonly supportsDynamicQris = false;
  readonly supportsDisbursement = false;
  readonly supportsAutoSettlement = false;

  async createPayment(): Promise<ProviderCreatePaymentResult> {
    return {
      success: false,
      providerName: this.name,
      integrationReady: false,
      errorCode: "PROVIDER_NOT_CONFIGURED",
      errorMessage:
        "Integrasi payment provider belum aktif. Atur PAYMENT_PROVIDER dan API credential pada environment variables untuk menghasilkan QRIS dinamis atau payment link sungguhan.",
    };
  }

  async getPaymentStatus(): Promise<ProviderStatusResult> {
    return {
      success: false,
      errorMessage: "Payment provider belum dikonfigurasi.",
    };
  }

  async verifyWebhook(): Promise<ProviderWebhookVerification> {
    return {
      valid: false,
      reason: "Webhook ditolak karena payment provider belum dikonfigurasi.",
    };
  }

  async createDisbursement(
    _input: ProviderDisbursementInput
  ): Promise<ProviderDisbursementResult> {
    return {
      success: false,
      providerName: this.name,
      integrationReady: false,
      errorCode: "PAYOUT_PROVIDER_NOT_CONFIGURED",
      errorMessage:
        "Integrasi disbursement provider belum aktif. Atur PAYOUT_PROVIDER dan kredensial API provider terlebih dahulu.",
    };
  }

  async getDisbursementStatus() {
    return {
      success: false,
      errorMessage: "Disbursement provider belum dikonfigurasi.",
    };
  }

  async getSettlementStatus() {
    return {
      success: false,
      supported: false,
      message:
        "Settlement otomatis bergantung pada API provider yang aktif. Saat ini berjalan dalam mode Sandbox / pencatatan internal.",
    };
  }

  async refundPayment() {
    return {
      success: false,
      errorMessage: "Refund tidak tersedia saat provider belum dikonfigurasi.",
    };
  }
}
