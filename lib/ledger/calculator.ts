export const DEFAULT_SETTLEMENT_FEE_PERCENT = 1.5;
export const DEFAULT_WITHDRAWAL_FEE_IDR = 1500;
export const DEFAULT_MIN_WITHDRAWAL_IDR = 10000;
export const DEFAULT_MAX_WITHDRAWAL_IDR = 100000000;

export interface SettlementCalculation {
  grossAmount: number;
  providerFeeAmount: number;
  eligibleBaseAmount: number;
  platformFeeRate: number;
  platformFeeAmount: number;
  netSettlementAmount: number;
}

/**
 * Calculates PayNusa settlement with transparent separation of provider fee
 * and platform fee (1.5%), ensuring fees are never double-charged.
 *
 * Example (no provider fee):
 * - Gross: Rp100.000
 * - Settlement Fee (1,5%): Rp1.500
 * - Net Settlement: Rp98.500
 */
export function calculateSettlement(
  grossAmount: number,
  providerFeeAmount = 0,
  platformFeePercent = DEFAULT_SETTLEMENT_FEE_PERCENT
): SettlementCalculation {
  if (!Number.isFinite(grossAmount) || grossAmount < 0) {
    throw new Error("Gross settlement amount must be a non-negative number.");
  }
  if (!Number.isFinite(providerFeeAmount) || providerFeeAmount < 0) {
    throw new Error("Provider fee amount must be a non-negative number.");
  }
  if (platformFeePercent < 0 || platformFeePercent > 100) {
    throw new Error("Platform fee percent must be between 0 and 100.");
  }

  const roundedGross = Math.round(grossAmount);
  const roundedProviderFee = Math.round(providerFeeAmount);
  const eligibleBaseAmount = Math.max(0, roundedGross - roundedProviderFee);
  const platformFeeRate = platformFeePercent / 100;
  const platformFeeAmount = Math.round(eligibleBaseAmount * platformFeeRate);
  const netSettlementAmount = Math.max(0, eligibleBaseAmount - platformFeeAmount);

  return {
    grossAmount: roundedGross,
    providerFeeAmount: roundedProviderFee,
    eligibleBaseAmount,
    platformFeeRate,
    platformFeeAmount,
    netSettlementAmount,
  };
}

export interface WithdrawalCalculation {
  requestedAmount: number;
  feeAmount: number;
  totalDebited: number;
}

/**
 * Calculates PayNusa withdrawal cost.
 * Example:
 * - Nominal pencairan: Rp100.000
 * - Biaya transfer platform: Rp1.500
 * - Total saldo yang dipotong: Rp101.500
 */
export function calculateWithdrawal(
  requestedAmount: number,
  feeAmount = DEFAULT_WITHDRAWAL_FEE_IDR
): WithdrawalCalculation {
  if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
    throw new Error("Nominal pencairan harus lebih besar dari Rp0.");
  }
  const roundedAmount = Math.round(requestedAmount);
  const roundedFee = Math.max(0, Math.round(feeAmount));
  return {
    requestedAmount: roundedAmount,
    feeAmount: roundedFee,
    totalDebited: roundedAmount + roundedFee,
  };
}

export interface LedgerEntryLine {
  debit: number;
  credit: number;
}

/**
 * Verifies the fundamental double-entry accounting invariant:
 * Total Debit === Total Credit.
 */
export function isBalancedJournal(entries: LedgerEntryLine[]): boolean {
  if (entries.length < 2) return false;
  const totalDebit = entries.reduce((sum, e) => sum + e.debit, 0);
  const totalCredit = entries.reduce((sum, e) => sum + e.credit, 0);
  return totalDebit > 0 && totalDebit === totalCredit;
}

/**
 * Computes next settlement timestamp in UTC from a given schedule (aligned to WIB UTC+7).
 */
export function getNextSettlementTimeUTC(
  schedule: "realtime" | "hourly_1" | "hourly_6" | "hourly_12" | "daily" | "custom",
  customHourWib = 23,
  fromDate: Date = new Date()
): Date {
  const next = new Date(fromDate.getTime());

  switch (schedule) {
    case "realtime":
      return next;
    case "hourly_1":
      next.setUTCMinutes(0, 0, 0);
      next.setUTCHours(next.getUTCHours() + 1);
      return next;
    case "hourly_6": {
      const h = next.getUTCHours();
      const nextH = (Math.floor(h / 6) + 1) * 6;
      next.setUTCMinutes(0, 0, 0);
      next.setUTCHours(nextH);
      return next;
    }
    case "hourly_12": {
      const h = next.getUTCHours();
      const nextH = (Math.floor(h / 12) + 1) * 12;
      next.setUTCMinutes(0, 0, 0);
      next.setUTCHours(nextH);
      return next;
    }
    case "custom": {
      // Convert custom WIB hour (UTC+7) to UTC hour
      const utcHour = (customHourWib - 7 + 24) % 24;
      next.setUTCHours(utcHour, 0, 0, 0);
      if (next <= fromDate) {
        next.setUTCDate(next.getUTCDate() + 1);
      }
      return next;
    }
    case "daily":
    default: {
      // Daily settlement at 23:00 WIB (16:00 UTC)
      next.setUTCHours(16, 0, 0, 0);
      if (next <= fromDate) {
        next.setUTCDate(next.getUTCDate() + 1);
      }
      return next;
    }
  }
}
