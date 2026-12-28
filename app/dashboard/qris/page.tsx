import { QrisTabsClient } from "@/components/qris/qris-tabs-client";
import { DynamicQrisPanel } from "@/components/qris/dynamic-qris-panel";

export default function QrisManagementPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          QRIS Management
        </h1>
        <p className="text-sm text-slate-500">
          <strong>QRIS Statis</strong> untuk unggah & kelola gambar QRIS toko Anda, serta <strong>QRIS Dinamis (API)</strong> sebagai pusat integrasi pembayaran otomatis untuk website merchant.
        </p>
      </div>

      <QrisTabsClient dynamicPanel={<DynamicQrisPanel />} />
    </div>
  );
}
