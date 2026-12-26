import type {
  MerchantStatus,
  PaymentEnv,
  QrisType,
  SettlementSchedule,
} from "./database";

export interface Merchant {
  id: string;
  user_id: string;
  merchant_code: string;
  business_name: string;
  business_category: string | null;
  business_description: string | null;
  business_email: string | null;
  business_phone: string | null;
  business_address: string | null;
  website_url: string | null;
  logo_url: string | null;
  status: MerchantStatus;
  kyc_provider_status: string;
  kyc_notes: string | null;
  environment: PaymentEnv;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MerchantSettings {
  id: string;
  merchant_id: string;
  settlement_schedule: SettlementSchedule;
  settlement_custom_hour: number | null;
  auto_settlement_enabled: boolean;
  notify_email_payment: boolean;
  notify_email_withdrawal: boolean;
  notify_email_settlement: boolean;
  callback_url: string | null;
  return_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface UploadedQris {
  id: string;
  merchant_id: string;
  display_name: string;
  store_name: string;
  qris_type: QrisType;
  image_url: string | null;
  storage_path: string | null;
  qris_payload: string | null;
  provider_name: string | null;
  provider_merchant_ref: string | null;
  is_active: boolean;
  is_primary: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export const SUPPORTED_BANKS = [
  { code: "BCA", name: "Bank Central Asia (BCA)" },
  { code: "BNI", name: "Bank Negara Indonesia (BNI)" },
  { code: "BRI", name: "Bank Rakyat Indonesia (BRI)" },
  { code: "MANDIRI", name: "Bank Mandiri" },
  { code: "BSI", name: "Bank Syariah Indonesia (BSI)" },
  { code: "PERMATA", name: "Bank Permata" },
  { code: "CIMB", name: "CIMB Niaga" },
  { code: "DANAMON", name: "Bank Danamon" },
] as const;

export const SUPPORTED_EWALLETS = [
  { code: "DANA", name: "DANA" },
  { code: "GOPAY", name: "GoPay" },
  { code: "OVO", name: "OVO" },
  { code: "SHOPEEPAY", name: "ShopeePay" },
] as const;

export const WEBHOOK_EVENTS = [
  "payment.pending",
  "payment.paid",
  "payment.failed",
  "payment.expired",
  "withdrawal.pending",
  "withdrawal.success",
  "withdrawal.failed",
  "settlement.created",
  "settlement.completed",
] as const;
