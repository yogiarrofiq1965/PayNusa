export type UserRole = "user" | "admin";
export type MerchantStatus =
  | "pending_verification"
  | "active"
  | "suspended"
  | "rejected";
export type PaymentEnv = "sandbox" | "production";
export type TransactionStatus =
  | "PENDING"
  | "PAID"
  | "EXPIRED"
  | "FAILED"
  | "REFUNDED"
  | "DISPUTED";
export type QrisType = "uploaded_static" | "provider_dynamic";
export type SettlementSchedule =
  | "realtime"
  | "hourly_1"
  | "hourly_6"
  | "hourly_12"
  | "daily"
  | "custom";
export type SettlementStatus =
  | "SCHEDULED"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED"
  | "MANUAL_REQUIRED";
export type WithdrawalStatus =
  | "PENDING"
  | "PROCESSING"
  | "SUCCESS"
  | "FAILED"
  | "CANCELLED";
export type PayoutMethodType = "bank_transfer" | "ewallet";
export type TicketStatus = "open" | "in_progress" | "resolved" | "closed";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  avatar_url: string | null;
  pin_updated_at: string | null;
  two_factor_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface BalanceSnapshot {
  id: string;
  merchant_id: string;
  currency: string;
  pending_balance: number;
  available_balance: number;
  settlement_balance: number;
  withdrawable_balance: number;
  held_balance: number;
  updated_at: string;
}
