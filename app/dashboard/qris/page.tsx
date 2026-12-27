"use client";

import { useState } from "react";
import { QrCode, Webhook } from "lucide-react";
import { StaticQrisPanel } from "@/components/qris/static-qris-panel";
import { DynamicQrisPanel } from "@/components/qris/dynamic-qris-panel";

export default function QrisManagementPage() {
  const [tab, setTab] = useState<"static" | "dynamic">("static");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          QRIS Management
        </h1>
        <p className="text-sm text-slate-500">
          Pengelolaan <strong>QRIS Statis</strong> dan <strong>QRIS Dinamis</strong> dipisahkan sepenuhnya agar data tidak tercampur.
        </p>
      </div>

      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        <button
          type="button"
          onClick={() => setTab("static")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
            tab === "static"
              ? "bg-indigo-900 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <QrCode className="h-4 w-4" />
          QRIS Statis
        </button>
        <button
          type="button"
          onClick={() => setTab("dynamic")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
            tab === "dynamic"
              ? "bg-indigo-900 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Webhook className="h-4 w-4" />
          QRIS Dinamis
        </button>
      </div>

      {tab === "static" ? <StaticQrisPanel /> : <DynamicQrisPanel />}
    </div>
  );
}
