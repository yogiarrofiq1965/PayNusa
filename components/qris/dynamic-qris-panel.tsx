"use client";

import { useEffect, useState } from "react";
import {
  QrCode,
  Loader2,
  Webhook,
  Eye,
  RotateCw,
  AlertCircle,
  CheckCircle2,
  X,
} from "lucide-react";
import { formatIDR, formatWIB } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/dashboard/status-badge";

interface DynamicQrisRow {
  id: string;
  reference_id: string;
  external_reference: string | null;
  transaction_id: string | null;
  merchant_name: string;
  amount: number;
  description: string | null;
  callback_url: string | null;
  qris_payload: string | null;
  qris_image_url: string | null;
  provider_name: string;
  payment_status: "Pending" | "Processing" | "Paid" | "Failed" | "Expired" | "Cancelled";
  callback_status: "Pending" | "Success" | "Failed" | "Retrying";
  callback_attempts: number;
  callback_last_sent_at: string | null;
  callback_last_http_status: number | null;
  callback_last_response: string | null;
  expires_at: string;
  created_at: string;
}

interface CallbackLogRow {
  id: string;
  dynamic_qris_id: string;
  event_type: string;
  http_status: number | null;
  response_body: string | null;
  attempt_number: number;
  status: string;
  sent_at: string;
}

export function DynamicQrisPanel() {
  const [rows, setRows] = useState<DynamicQrisRow[]>([]);
  const [logs, setLogs] = useState<CallbackLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [merchantName, setMerchantName] = useState("");
  const [amount, setAmount] = useState("25000");
  const [description, setDescription] = useState("");
  const [externalReference, setExternalReference] = useState("");
  const [callbackUrl, setCallbackUrl] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [callbackSecretOnce, setCallbackSecretOnce] = useState<string | null>(null);
  const [selected, setSelected] = useState<DynamicQrisRow | null>(null);

  async function loadDynamic() {
    setLoading(true);
    try {
      const res = await fetch("/api/merchant/dynamic-qris");
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: json.error || "Gagal memuat QRIS Dinamis." });
        return;
      }
      setRows(json.data || []);
      setLogs(json.callback_logs || []);
    } catch {
      setFeedback({ ok: false, text: "Gagal terhubung ke server." });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDynamic();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    setCallbackSecretOnce(null);

    try {
      const res = await fetch("/api/merchant/dynamic-qris", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          merchant_name: merchantName,
          amount: Number(amount),
          description: description || undefined,
          external_reference: externalReference || undefined,
          callback_url: callbackUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ ok: false, text: json.error || "Gagal membuat QRIS Dinamis." });
        return;
      }

      if (json.callback_secret) {
        setCallbackSecretOnce(json.callback_secret);
      }

      setFeedback({
        ok: true,
        text: json.provider_message
          ? `QRIS Dinamis ${json.data.reference_id} tersimpan (Pending). Catatan provider: ${json.provider_message}`
          : `QRIS Dinamis ${json.data.reference_id} berhasil dibuat.`,
      });

      setDescription("");
      setExternalReference("");
      loadDynamic();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetryCallback(id: string) {
    setFeedback(null);
    const res = await fetch("/api/merchant/dynamic-qris", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "retry_callback", id }),
    });
    const json = await res.json();
    setFeedback({
      ok: res.ok && json.success,
      text: json.error || `Status retry callback: ${json.callback_result?.status || "selesai"}`,
    });
    loadDynamic();
  }

  async function handleCancel(id: string) {
    const res = await fetch("/api/merchant/dynamic-qris", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", id }),
    });
    const json = await res.json();
    setFeedback({ ok: res.ok, text: json.message || json.error || "Diperbarui." });
    loadDynamic();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-xs text-indigo-900">
        <Webhook className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
        <div className="space-y-1">
          <p className="font-semibold text-sm">Kategori: QRIS Dinamis & Callback Otomatis</p>
          <p>
            Disimpan pada tabel khusus <code>dynamic_qris</code> dan terpisah dari QRIS Statis. Callback <strong>hanya dikirim oleh backend</strong> setelah payment provider mengirim notifikasi pembayaran resmi yang telah diverifikasi tanda tangannya.
          </p>
        </div>
      </div>

      {callbackSecretOnce && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
          <p className="font-semibold">Callback Signing Secret (Simpan Sekarang — hanya tampil sekali):</p>
          <code className="mt-1 block rounded border bg-white p-2 font-mono">{callbackSecretOnce}</code>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${
            feedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Buat QRIS Dinamis Baru</CardTitle>
          <CardDescription>
            Masukkan nama toko/merchant untuk membuka konfigurasi callback otomatis.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nama Toko / Merchant</Label>
                <Input
                  value={merchantName}
                  onChange={(e) => setMerchantName(e.target.value)}
                  placeholder="Contoh: Toko Digital Nusantara"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Nominal Pembayaran (IDR)</Label>
                <Input
                  type="number"
                  min={1000}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>External Reference / Transaction ID</Label>
                <Input
                  value={externalReference}
                  onChange={(e) => setExternalReference(e.target.value)}
                  placeholder="Contoh: INV-2026-001 (opsional)"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Deskripsi / Keterangan (opsional)</Label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Pembayaran pesanan pelanggan"
                />
              </div>
            </div>

            {merchantName.trim().length > 0 && (
              <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
                <p className="text-xs font-semibold text-indigo-900">
                  Konfigurasi Callback untuk Merchant: {merchantName}
                </p>
                <div className="space-y-1.5">
                  <Label>Callback URL (HTTPS Wajib di Produksi)</Label>
                  <Input
                    type="url"
                    value={callbackUrl}
                    onChange={(e) => setCallbackUrl(e.target.value)}
                    placeholder="https://tokoanda.com/api/nusapay-callback"
                    required
                  />
                  <p className="text-[11px] text-slate-600">
                    Diproteksi anti-SSRF (alamat localhost/IP privat ditolak). Callback dikirim dengan header <code>X-NusaPay-Signature</code> & <code>X-NusaPay-Idempotency-Key</code>.
                  </p>
                </div>
              </div>
            )}

            <Button type="submit" disabled={submitting || merchantName.trim().length < 2}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
              Buat QRIS Dinamis
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Daftar QRIS Dinamis</CardTitle>
          <CardDescription>Hanya menampilkan transaksi kategori dinamis.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Transaction / Ref</th>
                  <th className="px-5 py-3">Merchant</th>
                  <th className="px-5 py-3 text-right">Nominal</th>
                  <th className="px-5 py-3">Payment Status</th>
                  <th className="px-5 py-3">Callback Status</th>
                  <th className="px-5 py-3">Dibuat (WIB)</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                      Memuat daftar QRIS Dinamis...
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                      Belum ada QRIS Dinamis.
                    </td>
                  </tr>
                ) : (
                  rows.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-mono text-xs text-indigo-900">
                        {item.reference_id}
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-900">
                        {item.merchant_name}
                      </td>
                      <td className="px-5 py-3 text-right font-medium tabular-nums">
                        {formatIDR(Number(item.amount))}
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge status={item.payment_status} />
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge status={item.callback_status} />
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500">
                        {formatWIB(item.created_at)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => setSelected(item)}>
                            <Eye className="h-3.5 w-3.5" />
                            Detail
                          </Button>
                          {item.payment_status === "Paid" && item.callback_status !== "Success" && (
                            <Button size="sm" variant="outline" onClick={() => handleRetryCallback(item.id)}>
                              <RotateCw className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {item.payment_status === "Pending" && (
                            <Button size="sm" variant="ghost" onClick={() => handleCancel(item.id)}>
                              Batal
                            </Button>
                          )}
                        </div>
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
          <CardTitle>Log Pengiriman Callback QRIS Dinamis</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Event</th>
                  <th className="px-5 py-3">Waktu (WIB)</th>
                  <th className="px-5 py-3">HTTP</th>
                  <th className="px-5 py-3">Attempt</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-6 text-center text-slate-500">
                      Belum ada log pengiriman callback.
                    </td>
                  </tr>
                ) : (
                  logs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-5 py-2.5 font-mono text-xs">{l.event_type}</td>
                      <td className="px-5 py-2.5 text-xs text-slate-500">{formatWIB(l.sent_at)}</td>
                      <td className="px-5 py-2.5 text-xs">{l.http_status ?? "-"}</td>
                      <td className="px-5 py-2.5 text-xs">#{l.attempt_number}</td>
                      <td className="px-5 py-2.5 text-right"><StatusBadge status={l.status} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Detail QRIS Dinamis</h3>
              <button onClick={() => setSelected(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            {selected.qris_image_url ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                <img src={selected.qris_image_url} alt="QR Code" className="mx-auto max-h-44 rounded" />
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                {selected.qris_payload
                  ? `QR Payload tersedia (${selected.qris_payload.slice(0, 28)}...)`
                  : "QR Code menunggu konfigurasi API provider aktif."}
              </div>
            )}

            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div><dt className="text-slate-500">Nama Merchant</dt><dd className="font-semibold text-slate-900">{selected.merchant_name}</dd></div>
              <div><dt className="text-slate-500">Nominal</dt><dd className="font-semibold tabular-nums text-slate-900">{formatIDR(Number(selected.amount))}</dd></div>
              <div><dt className="text-slate-500">Transaction ID</dt><dd className="font-mono text-indigo-900">{selected.reference_id}</dd></div>
              <div><dt className="text-slate-500">External Reference</dt><dd className="font-mono">{selected.external_reference || "-"}</dd></div>
              <div className="col-span-2"><dt className="text-slate-500">Callback URL</dt><dd className="break-all font-mono text-slate-800">{selected.callback_url || "-"}</dd></div>
              <div><dt className="text-slate-500">Payment Status</dt><dd className="mt-1"><StatusBadge status={selected.payment_status} /></dd></div>
              <div><dt className="text-slate-500">Callback Status</dt><dd className="mt-1"><StatusBadge status={selected.callback_status} /></dd></div>
              <div><dt className="text-slate-500">Created At</dt><dd>{formatWIB(selected.created_at)}</dd></div>
              <div><dt className="text-slate-500">Expired At</dt><dd>{formatWIB(selected.expires_at)}</dd></div>
              <div><dt className="text-slate-500">Last HTTP Status</dt><dd>{selected.callback_last_http_status ?? "-"}</dd></div>
              <div><dt className="text-slate-500">Attempts</dt><dd>{selected.callback_attempts}</dd></div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
