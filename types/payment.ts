import type { PaymentEnv, TransactionStatus } from "./database";

export interface PaymentRequestInput {
  amount: number;
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  description?: string;
  payment_method?: "QRIS" | "PAYMENT_LINK";
  external_id?: string;
  idempotency_key?: string;
  expires_in_seconds?: number;
  metadata?: Record<string, unknown>;
}

export interface TransactionRecord {
  id: string;
  merchant_id: string;
  user_id: string;
  reference_id: string;
  external_id: string | null;
  idempotency_key: string | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  description: string | null;
  amount: number;
  provider_fee: number;
  platform_fee: number;
  net_amount: number;
  currency: string;
  payment_method: string;
  qris_id: string | null;
  qris_payload: string | null;
  payment_url: string | null;
  provider_name: string;
  provider_reference: string | null;
  environment: PaymentEnv;
  status: TransactionStatus;
  settled_at: string | null;
  paid_at: string | null;
  expired_at: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface ProviderCreatePaymentResult {
  success: boolean;
  providerName: string;
  providerReference?: string;
  qrisString?: string;
  qrisImageUrl?: string;
  checkoutUrl?: string;
  expiresAt?: string;
  rawResponse?: Record<string, unknown>;
  errorCode?: string;
  errorMessage?: string;
  integrationReady: boolean;
}

export interface ProviderStatusResult {
  success: boolean;
  status?: TransactionStatus;
  providerReference?: string;
  providerFee?: number;
  rawResponse?: Record<string, unknown>;
  errorMessage?: string;
}

export interface ProviderWebhookVerification {
  valid: boolean;
  eventId?: string;
  eventType?: string;
  referenceId?: string;
  providerReference?: string;
  status?: TransactionStatus | "SUCCESS" | "FAILED" | "PENDING";
  amount?: number;
  providerFee?: number;
  reason?: string;
  rawPayload?: Record<string, unknown>;
}

export interface ProviderDisbursementInput {
  referenceId: string;
  amount: number;
  channelCode: string;
  accountNumber: string;
  accountHolderName: string;
  description?: string;
  idempotencyKey?: string;
}

export interface ProviderDisbursementResult {
  success: boolean;
  providerName: string;
  providerReference?: string;
  status?: "PENDING" | "PROCESSING" | "SUCCESS" | "FAILED";
  rawResponse?: Record<string, unknown>;
  errorCode?: string;
  errorMessage?: string;
  integrationReady: boolean;
}

export interface PaymentProviderAdapter {
  readonly name: string;
  readonly isConfigured: boolean;
  readonly supportsDynamicQris: boolean;
  readonly supportsDisbursement: boolean;
  readonly supportsAutoSettlement: boolean;

  createPayment(input: {
    referenceId: string;
    amount: number;
    currency: string;
    customerName?: string;
    customerEmail?: string;
    description?: string;
    paymentMethod: string;
    expiresInSeconds: number;
    callbackUrl?: string;
  }): Promise<ProviderCreatePaymentResult>;

  getPaymentStatus(providerReference: string): Promise<ProviderStatusResult>;

  verifyWebhook(
    headers: Headers,
    rawBody: string
  ): Promise<ProviderWebhookVerification>;

  createDisbursement(
    input: ProviderDisbursementInput
  ): Promise<ProviderDisbursementResult>;

  getDisbursementStatus(
    providerReference: string
  ): Promise<{ success: boolean; status?: string; rawResponse?: Record<string, unknown>; errorMessage?: string }>;

  getSettlementStatus(
    providerSettlementRef: string
  ): Promise<{ success: boolean; status?: string; supported: boolean; message?: string }>;

  refundPayment(input: {
    providerReference: string;
    amount: number;
    reason?: string;
  }): Promise<{ success: boolean; refundReference?: string; errorMessage?: string }>;
}
