import { getPaymentProvider } from "./index";

/**
 * Separated Payment Provider Adapter interface (v2)
 * Responsible ONLY for payment acceptance, QRIS, verification, and settlement reporting.
 */
export interface PaymentProviderAdapterV2 {
  readonly providerName: string;
  readonly isConfigured: boolean;

  createDynamicQR(input: {
    referenceId: string;
    amount: number;
    description?: string;
    expiresInSeconds?: number;
  }): Promise<{
    success: boolean;
    integrationReady: boolean;
    providerReference?: string;
    qrisString?: string;
    qrisImageUrl?: string;
    expiresAt?: string;
    errorMessage?: string;
  }>;

  getPaymentStatus(providerReference: string): Promise<{
    success: boolean;
    status?: string;
    providerFee?: number;
    errorMessage?: string;
  }>;

  verifyPaymentCallback(headers: Headers, rawBody: string): Promise<{
    valid: boolean;
    eventId?: string;
    referenceId?: string;
    status?: string;
    amount?: number;
    reason?: string;
  }>;

  getStaticQR(merchantId: string): Promise<{
    supported: boolean;
    message: string;
    merchantId: string;
  }>;

  reconcilePayment(referenceId: string, providerReference: string): Promise<{
    supported: boolean;
    matched: boolean;
    status?: string;
    message?: string;
  }>;

  getSettlementReport(settlementDate: string): Promise<{
    supported: boolean;
    settlementDate: string;
    items: Array<Record<string, unknown>>;
    message?: string;
  }>;
}

export function getPaymentProviderV2(overrideName?: string): PaymentProviderAdapterV2 {
  const adapter = getPaymentProvider(overrideName);

  return {
    providerName: adapter.name,
    isConfigured: adapter.isConfigured,

    async createDynamicQR(input) {
      const res = await adapter.createPayment({
        referenceId: input.referenceId,
        amount: input.amount,
        currency: "IDR",
        description: input.description,
        paymentMethod: "QRIS",
        expiresInSeconds: input.expiresInSeconds ?? 1800,
      });
      return {
        success: res.success,
        integrationReady: res.integrationReady,
        providerReference: res.providerReference,
        qrisString: res.qrisString,
        qrisImageUrl: res.qrisImageUrl,
        expiresAt: res.expiresAt,
        errorMessage: res.errorMessage,
      };
    },

    async getPaymentStatus(providerReference) {
      return adapter.getPaymentStatus(providerReference);
    },

    async verifyPaymentCallback(headers, rawBody) {
      return adapter.verifyWebhook(headers, rawBody);
    },

    async getStaticQR(merchantId) {
      return {
        supported: false,
        merchantId,
        message:
          "QRIS Statis dikelola oleh merchant melalui tabel uploaded_qris (tidak dibuat otomatis oleh adapter provider).",
      };
    },

    async reconcilePayment(_referenceId, providerReference) {
      if (!adapter.isConfigured) {
        return {
          supported: false,
          matched: false,
          message: "Provider pembayaran belum dikonfigurasi untuk rekonsiliasi otomatis.",
        };
      }
      const status = await adapter.getPaymentStatus(providerReference);
      return {
        supported: true,
        matched: status.success,
        status: status.status,
        message: status.errorMessage,
      };
    },

    async getSettlementReport(settlementDate) {
      const status = await adapter.getSettlementStatus(settlementDate);
      return {
        supported: status.supported,
        settlementDate,
        items: [],
        message:
          status.message ||
          "Laporan settlement otomatis memerlukan API kontrak settlement dari mitra pembayaran berizin.",
      };
    },
  };
}
