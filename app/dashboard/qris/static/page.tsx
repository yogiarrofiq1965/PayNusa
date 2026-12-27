import { StaticQrisPanel } from "@/components/qris/static-qris-panel";

export default function StaticQrisPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">QRIS Statis</h1>
        <p className="text-sm text-slate-500">Daftar dan pengelolaan QRIS Statis milik merchant.</p>
      </div>
      <StaticQrisPanel />
    </div>
  );
}
