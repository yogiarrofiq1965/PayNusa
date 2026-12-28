import { describe, it, expect } from "vitest";
import { maskAccountNumber, getPayoutProviderV2 } from "@/lib/providers/payout-adapter";
import { getPaymentProviderV2 } from "@/lib/providers/payment-adapter";
import { calculateSettlement, calculateWithdrawal, isBalancedJournal } from "@/lib/ledger/calculator";

describe("Balance & Settlement v2 + Dual Provider Adapters", () => {
  it("masks bank account and e-wallet numbers safely", () => {
    expect(maskAccountNumber("1234567890")).toBe("******7890");
    expect(maskAccountNumber("081234567890")).toBe("********7890");
    expect(maskAccountNumber("1234")).toBe("1234");
  });

  it("payment adapter v2 never fabricates dynamic QR or settlement reports when unconfigured", async () => {
    const adapter = getPaymentProviderV2("unconfigured");
    expect(adapter.isConfigured).toBe(false);

    const qr = await adapter.createDynamicQR({ referenceId: "TXN-TEST-1", amount: 25000 });
    expect(qr.success).toBe(false);
    expect(qr.integrationReady).toBe(false);

    const recon = await adapter.reconcilePayment("TXN-TEST-1", "PROV-1");
    expect(recon.supported).toBe(false);
    expect(recon.matched).toBe(false);

    const report = await adapter.getSettlementReport("2026-12-29");
    expect(report.supported).toBe(false);
  });

  it("payout adapter v2 never fakes destination verification or payouts when unconfigured", async () => {
    const adapter = getPayoutProviderV2();
    expect(adapter.providerName).toBe("unconfigured");

    const ver = await adapter.verifyDestination({
      destinationType: "bank_transfer",
      destinationCode: "BCA",
      accountNumber: "1234567890",
      accountHolderName: "Demo Merchant",
    });
    expect(ver.verified).toBe(false);
    expect(ver.status).toBe("requires_provider");

    const payout = await adapter.createPayout({
      referenceId: "WDR-TEST-1",
      amount: 50000,
      destinationCode: "BCA",
      accountNumber: "1234567890",
      accountHolderName: "Demo Merchant",
      idempotencyKey: "WDR-TEST-1",
    });
    expect(payout.success).toBe(false);
    expect(payout.integrationReady).toBe(false);
  });

  it("keeps Pending -> Available -> Reserved double-entry journals strictly balanced", () => {
    const gross = 100_000;
    const stl = calculateSettlement(gross, 0, 1.5);
    const wd = calculateWithdrawal(50_000, 1_500);

    // 1. Payment PAID: Debit clearing 100k, Credit pending 100k
    expect(isBalancedJournal([{ debit: gross, credit: 0 }, { debit: 0, credit: gross }])).toBe(true);

    // 2. Daily Settlement: Debit pending 100k, Credit available 98.5k, Credit platform fee 1.5k
    expect(
      isBalancedJournal([
        { debit: stl.grossAmount, credit: 0 },
        { debit: 0, credit: stl.netSettlementAmount },
        { debit: 0, credit: stl.platformFeeAmount },
      ])
    ).toBe(true);

    // 3. Withdrawal Reservation: Debit available 51.5k, Credit reserved 51.5k
    expect(
      isBalancedJournal([
        { debit: wd.totalDebited, credit: 0 },
        { debit: 0, credit: wd.totalDebited },
      ])
    ).toBe(true);
  });
});
