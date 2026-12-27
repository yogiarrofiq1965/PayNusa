import { DynamicQrisPanel } from "@/components/qris/dynamic-qris-panel";

export default function DynamicQrisPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">QRIS Dinamis</h1>
        <p className="text-sm text-slate-500">Buat QRIS Dinamis dengan konfigurasi merchant dan callback otomatis.</p>
      </div>
      <DynamicQrisPanel />
    </div>
  );
}
