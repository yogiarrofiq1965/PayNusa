import { describe, it, expect } from "vitest";
import {
  calculateSettlement,
  calculateWithdrawal,
  isBalancedJournal,
  getNextSettlementTimeUTC,
} from "@/lib/ledger/calculator";

describe("Financial Calculation Engine (Ledger, Settlement 1.5%, Withdrawal Rp1.500)", () => {
  it("calculates settlement fee 1.5% on Rp100.000 correctly", () => {
    const res = calculateSettlement(100_000, 0, 1.5);
    expect(res.grossAmount).toBe(100_000);
    expect(res.providerFeeAmount).toBe(0);
    expect(res.eligibleBaseAmount).toBe(100_000);
    expect(res.platformFeeAmount).toBe(1_500);
    expect(res.netSettlementAmount).toBe(98_500);
  });

  it("separates provider fee so fees are never double-charged", () => {
    const res = calculateSettlement(100_000, 700, 1.5);
    expect(res.eligibleBaseAmount).toBe(99_300);
    expect(res.platformFeeAmount).toBe(Math.round(99_300 * 0.015));
    expect(res.netSettlementAmount).toBe(99_300 - res.platformFeeAmount);
  });

  it("calculates withdrawal fee Rp1.500 on Rp100.000 correctly", () => {
    const res = calculateWithdrawal(100_000, 1_500);
    expect(res.requestedAmount).toBe(100_000);
    expect(res.feeAmount).toBe(1_500);
    expect(res.totalDebited).toBe(101_500);
  });

  it("rejects zero or negative withdrawal amounts", () => {
    expect(() => calculateWithdrawal(0)).toThrow();
    expect(() => calculateWithdrawal(-50_000)).toThrow();
  });

  it("validates double-entry ledger balance invariant", () => {
    // Settlement journal: Debit pending 100.000, Credit available 98.500, Credit platform rev 1.500
    expect(
      isBalancedJournal([
        { debit: 100_000, credit: 0 },
        { debit: 0, credit: 98_500 },
        { debit: 0, credit: 1_500 },
      ])
    ).toBe(true);

    // Unbalanced journal must fail
    expect(
      isBalancedJournal([
        { debit: 100_000, credit: 0 },
        { debit: 0, credit: 98_000 },
      ])
    ).toBe(false);
  });

  it("computes next daily settlement in UTC aligned to 23:00 WIB (16:00 UTC)", () => {
    const base = new Date("2026-12-27T10:00:00.000Z");
    const next = getNextSettlementTimeUTC("daily", 23, base);
    expect(next.toISOString()).toBe("2026-12-27T16:00:00.000Z");
  });
});
