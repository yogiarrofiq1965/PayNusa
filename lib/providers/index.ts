import type { PaymentProviderAdapter } from "@/types/payment";
import { UnconfiguredProviderAdapter } from "./unconfigured";
import { XenditProviderAdapter } from "./xendit";
import { MidtransProviderAdapter } from "./midtrans";

export function getPaymentProvider(
  overrideName?: string
): PaymentProviderAdapter {
  const provider = (
    overrideName ||
    process.env.PAYMENT_PROVIDER ||
    "unconfigured"
  ).toLowerCase();

  switch (provider) {
    case "xendit":
      return new XenditProviderAdapter();
    case "midtrans":
      return new MidtransProviderAdapter();
    default:
      return new UnconfiguredProviderAdapter();
  }
}

export function getPayoutProvider(): PaymentProviderAdapter {
  const payoutName = (
    process.env.PAYOUT_PROVIDER ||
    process.env.PAYMENT_PROVIDER ||
    "unconfigured"
  ).toLowerCase();

  return getPaymentProvider(payoutName);
}

export function getProviderIntegrationSummary() {
  const payment = getPaymentProvider();
  const payout = getPayoutProvider();
  return {
    paymentProvider: payment.name,
    paymentConfigured: payment.isConfigured,
    supportsDynamicQris: payment.supportsDynamicQris,
    payoutProvider: payout.name,
    payoutConfigured: payout.isConfigured,
    supportsDisbursement: payout.supportsDisbursement,
    environment:
      process.env.PAYMENT_ENV === "production" ? "production" : "sandbox",
  };
}
