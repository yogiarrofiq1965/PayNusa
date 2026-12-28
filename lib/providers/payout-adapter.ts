import { getPayoutProvider } from "./index";

/**
 * Masks bank account or e-wallet numbers so full numbers are not unnecessarily exposed.
 * Example: "1234567890" -> "******7890"
 */
export function maskAccountNumber(accountNumber: string): string {
  const clean = String(accountNumber || "").trim();
  if (clean.length <= 4) return clean;
  return `${"*".repeat(clean.length - 4)}${clean.slice(-4)}`;
}

/**
 * Separated Payout / Disbursement Provider Adapter interface (v2).
 * Responsible ONLY for destination verification, payout execution, status, and reporting.
 */
export interface PayoutProviderAdapterV2 {
  readonly providerName: string;
  readonly isConfigured: boolean;
  readonly supportsDisbursement: boolean;

  verifyDestination(input: {
    destinationType: "bank_transfer" | "ewallet";
    destinationCode: string;
    accountNumber: string;
    accountHolderName: string;
  }): Promise<{
    verified: boolean;
    integrationReady: boolean;
    providerToken?: string;
    status: "pending" | "verified" | "rejected" | "requires_provider";
    message: string;
  }>;

  getMerchantSettlement(merchantRef: string): Promise<{
    supported: boolean;
    message: string;
    merchantRef: string;
  }>;

  getPayoutStatus(providerReference: string): Promise<{
    success: boolean;
    status?: string;
    errorMessage?: string;
  }>;

  createPayout(input: {
    referenceId: string;
    amount: number;
    destinationCode: string;
    accountNumber: string;
    accountHolderName: string;
    idempotencyKey: string;
  }): Promise<{
    success: boolean;
    integrationReady: boolean;
    providerReference?: string;
    status?: string;
    errorMessage?: string;
  }>;

  verifyPayoutCallback(headers: Headers, rawBody: string): Promise<{
    valid: boolean;
    eventId?: string;
    referenceId?: string;
    status?: string;
    reason?: string;
  }>;

  getPayoutReport(date: string): Promise<{
    supported: boolean;
    date: string;
    items: Array<Record<string, unknown>>;
    message: string;
  }>;
}

export function getPayoutProviderV2(): PayoutProviderAdapterV2 {
  const adapter = getPayoutProvider();

  return {
    providerName: adapter.name,
    isConfigured: adapter.isConfigured,
    supportsDisbursement: adapter.supportsDisbursement,

    async verifyDestination(input) {
      if (!adapter.isConfigured || !adapter.supportsDisbursement) {
        return {
          verified: false,
          integrationReady: false,
          status: "requires_provider",
          message: `Verifikasi rekening ${input.destinationCode} memerlukan kredensial mitra payout yang aktif.`,
        };
      }
      return {
        verified: false,
        integrationReady: true,
        status: "pending",
        message: "Tujuan pencairan tercatat dan menunggu validasi resmi dari mitra payout.",
      };
    },

    async getMerchantSettlement(merchantRef) {
      return {
        supported: false,
        merchantRef,
        message: "Informasi settlement mitra memerlukan integrasi API laporan settlement provider.",
      };
    },

    async getPayoutStatus(providerReference) {
      return adapter.getDisbursementStatus(providerReference);
    },

    async createPayout(input) {
      const res = await adapter.createDisbursement({
        referenceId: input.referenceId,
        amount: input.amount,
        channelCode: input.destinationCode,
        accountNumber: input.accountNumber,
        accountHolderName: input.accountHolderName,
        idempotencyKey: input.idempotencyKey,
      });
      return {
        success: res.success,
        integrationReady: res.integrationReady,
        providerReference: res.providerReference,
        status: res.status,
        errorMessage: res.errorMessage,
      };
    },

    async verifyPayoutCallback(headers, rawBody) {
      return adapter.verifyWebhook(headers, rawBody);
    },

    async getPayoutReport(date) {
      return {
        supported: false,
        date,
        items: [],
        message: "Laporan payout mitra belum dikonfigurasi.",
      };
    },
  };
}
