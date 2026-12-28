import { DynamicQrisPanel } from "@/components/qris/dynamic-qris-panel";

export default function DynamicQrisPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          QRIS Dinamis — Integrasi API
        </h1>
        <p className="text-sm text-slate-500">
          Pusat informasi, endpoint, dan dokumentasi integrasi API pembayaran QRIS Dinamis untuk website merchant.
        </p>
      </div>
      <DynamicQrisPanel />
    </div>
  );
}
