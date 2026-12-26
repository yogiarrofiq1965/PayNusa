import { CreditCard, Info } from "lucide-react";
import { getAuthContext } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getProviderIntegrationSummary } from "@/lib/providers";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/dashboard/status-badge";

export default async function PaymentMethodsPage() {
  const ctx = await getAuthContext();
  const supabase = await createServerSupabaseClient();
  const provider = getProviderIntegrationSummary();

  let methods: Array<{
    id: string;
    code: string;
    name: string;
    provider_name: string;
    is_enabled: boolean;
    supports_dynamic_qris: boolean;
    supports_auto_webhook: boolean;
  }> = [];

  if (supabase && ctx?.merchant) {
    const { data } = await supabase
      .from("payment_methods")
      .select("*")
      .eq("merchant_id", ctx.merchant.id);
    methods = data || [];
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Metode Pembayaran
        </h1>
        <p className="text-sm text-slate-500">
          Status kanal pembayaran dan kesiapan koneksi provider aktif.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-xs text-indigo-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Provider aktif saat ini: <strong>{provider.paymentProvider}</strong> ({provider.paymentConfigured ? "Terkonfigurasi" : "Belum dikonfigurasi"}). Mode: <strong>{provider.environment}</strong>.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {methods.length === 0 ? (
          <Card className="md:col-span-2">
            <CardContent className="py-10 text-center text-sm text-slate-500">
              Data metode pembayaran akan muncul setelah akun terhubung ke Supabase.
            </CardContent>
          </Card>
        ) : (
          methods.map((m) => (
            <Card key={m.id}>
              <CardHeader className="flex flex-row items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-900">
                    <CreditCard className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base">{m.name}</CardTitle>
                    <CardDescription>{m.code}</CardDescription>
                  </div>
                </div>
                <StatusBadge status={m.is_enabled ? "active" : "EXPIRED"} />
              </CardHeader>
              <CardContent className="space-y-1 text-xs text-slate-600">
                <p>Provider: <span className="font-medium">{m.provider_name}</span></p>
                <p>QRIS Dinamis: <span className="font-medium">{m.supports_dynamic_qris ? "Ya" : "Menunggu konfigurasi provider"}</span></p>
                <p>Webhook Otomatis: <span className="font-medium">{m.supports_auto_webhook ? "Aktif" : "Menunggu konfigurasi provider"}</span></p>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
