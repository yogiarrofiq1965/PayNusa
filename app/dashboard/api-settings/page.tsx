"use client";

import { useEffect, useState } from "react";
import { KeyRound, Plus, RotateCw, Trash2, Copy, AlertTriangle } from "lucide-react";
import { formatWIB } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/dashboard/status-badge";

interface ApiKeyRow {
  id: string;
  name: string;
  key_prefix: string;
  environment: string;
  is_active: boolean;
  last_used_at: string | null;
  created_at: string;
}

export default function ApiSettingsPage() {
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [name, setName] = useState("Server Production");
  const [newSecret, setNewSecret] = useState<{ api_key: string; secret_key: string } | null>(null);
  const [codeTab, setCodeTab] = useState<"js" | "node" | "php">("node");
  const [msg, setMsg] = useState<string | null>(null);

  async function loadKeys() {
    const res = await fetch("/api/merchant/api-keys");
    if (!res.ok) return;
    const json = await res.json();
    setKeys(json.data || []);
  }

  useEffect(() => {
    loadKeys();
  }, []);

  async function handleAction(action: "create" | "rotate" | "revoke", keyId?: string) {
    setMsg(null);
    const res = await fetch("/api/merchant/api-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, name, keyId }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error || "Operasi gagal.");
      return;
    }
    if (json.data?.api_key && json.data?.secret_key) {
      setNewSecret({ api_key: json.data.api_key, secret_key: json.data.secret_key });
    }
    setMsg(json.warning || json.message || "Berhasil.");
    loadKeys();
  }

  const snippets: Record<"js" | "node" | "php", string> = {
    js: `// JavaScript (Server-side Fetch)
const res = await fetch("https://your-domain.vercel.app/api/v1/payments", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-API-Key": process.env.PAYNUSA_API_KEY,
    "Idempotency-Key": "order-1001"
  },
  body: JSON.stringify({
    amount: 50000,
    payment_method: "QRIS",
    customer_name: "Budi",
    description: "Pembayaran Order #1001"
  })
});
const data = await res.json();`,
    node: `// Node.js dengan HMAC Signature + Nonce Anti-Replay
import crypto from "crypto";

const apiKey = process.env.PAYNUSA_API_KEY;
const secretKey = process.env.PAYNUSA_SECRET_KEY;
const secretHash = crypto.createHash("sha256").update(secretKey).digest("hex");
const timestamp = String(Math.floor(Date.now() / 1000));
const nonce = crypto.randomUUID();
const body = JSON.stringify({ amount: 50000, payment_method: "QRIS" });
const bodyHash = crypto.createHash("sha256").update(body).digest("hex");
const payload = \`\${timestamp}.\${nonce}.POST./api/v1/payments.\${bodyHash}\`;
const signature = crypto.createHmac("sha256", secretHash).update(payload).digest("hex");`,
    php: `<?php
// PHP cURL Example
$payload = json_encode([
  "amount" => 50000,
  "payment_method" => "QRIS",
  "customer_name" => "Budi"
]);

$ch = curl_init("https://your-domain.vercel.app/api/v1/payments");
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_HTTPHEADER, [
  "Content-Type: application/json",
  "X-API-Key: " . getenv("PAYNUSA_API_KEY"),
  "Idempotency-Key: order-1001"
]);
$response = curl_exec($ch);
curl_close($ch);`,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">API Settings</h1>
        <p className="text-sm text-slate-500">
          Kelola API Key dan Secret Key. Secret hanya ditampilkan sekali saat dibuat atau dirotasi.
        </p>
      </div>

      {newSecret && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <AlertTriangle className="h-4 w-4" />
            Simpan Kredensial Ini Sekarang (Tidak Akan Ditampilkan Lagi)
          </div>
          <div className="space-y-2 text-xs font-mono">
            <div className="flex items-center justify-between gap-2 rounded bg-white p-2.5 border">
              <span className="truncate">API Key: {newSecret.api_key}</span>
              <Button size="sm" variant="ghost" onClick={() => navigator.clipboard.writeText(newSecret.api_key)}>
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2 rounded bg-white p-2.5 border">
              <span className="truncate">Secret Key: {newSecret.secret_key}</span>
              <Button size="sm" variant="ghost" onClick={() => navigator.clipboard.writeText(newSecret.secret_key)}>
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {msg && !newSecret && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900">
          {msg}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Buat API Key Baru</CardTitle>
          <CardDescription>Gunakan nama deskriptif untuk setiap integrasi server.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama API Key" />
          <Button onClick={() => handleAction("create")}>
            <Plus className="h-4 w-4" />
            Generate Key
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-indigo-900" />
            Daftar API Key
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Nama</th>
                  <th className="px-5 py-3">Prefix</th>
                  <th className="px-5 py-3">Env</th>
                  <th className="px-5 py-3">Terakhir Dipakai</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {keys.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                      Belum ada API Key aktif.
                    </td>
                  </tr>
                ) : (
                  keys.map((k) => (
                    <tr key={k.id}>
                      <td className="px-5 py-3 font-medium">{k.name}</td>
                      <td className="px-5 py-3 font-mono text-xs">{k.key_prefix}...</td>
                      <td className="px-5 py-3"><StatusBadge status={k.environment} /></td>
                      <td className="px-5 py-3 text-xs text-slate-500">{formatWIB(k.last_used_at)}</td>
                      <td className="px-5 py-3"><StatusBadge status={k.is_active ? "active" : "EXPIRED"} /></td>
                      <td className="px-5 py-3 text-right">
                        {k.is_active && (
                          <div className="inline-flex gap-1.5">
                            <Button size="sm" variant="outline" onClick={() => handleAction("rotate", k.id)}>
                              <RotateCw className="h-3.5 w-3.5" />
                            </Button>
                            <Button size="sm" variant="destructive" onClick={() => handleAction("revoke", k.id)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Contoh Integrasi API</CardTitle>
          <div className="flex gap-2 pt-2">
            {(["node", "js", "php"] as const).map((tab) => (
              <Button
                key={tab}
                size="sm"
                variant={codeTab === tab ? "default" : "outline"}
                onClick={() => setCodeTab(tab)}
              >
                {tab === "node" ? "Node.js" : tab === "js" ? "JavaScript" : "PHP"}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs text-indigo-100">
            {snippets[codeTab]}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
