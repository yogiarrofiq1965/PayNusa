"use client";

import { useState } from "react";
import { QrCode, Code2 } from "lucide-react";
import { StaticQrisPanel } from "@/components/qris/static-qris-panel";

export function QrisTabsClient({
  dynamicPanel,
}: {
  dynamicPanel: React.ReactNode;
}) {
  const [tab, setTab] = useState<"static" | "dynamic">("static");

  return (
    <div className="space-y-6">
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
          <Code2 className="h-4 w-4" />
          QRIS Dinamis (API)
        </button>
      </div>

      {tab === "static" ? <StaticQrisPanel /> : dynamicPanel}
    </div>
  );
}
