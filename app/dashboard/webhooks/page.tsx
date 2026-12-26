"use client";

import { useEffect, useState } from "react";
import { Webhook, Plus, Send, RotateCw, Trash2 } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { WEBHOOK_EVENTS } from "@/types/merchant";
import { formatWIB } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/dashboard/status-badge";

interface EndpointRow {
  id: string;
  url: string;
  description: string | null;
  events: string[];
  is_active: boolean;
}

interface DeliveryRow {
  id: string;
  event_type: string;
  event_id: string;
  response_status: number | null;
  attempt_count: number;
  status: string;
  created_at: string;
}

export default function WebhooksPage() {
  const [endpoints, setEndpoints] = useState<EndpointRow[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRow[]>([]);
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>([...WEBHOOK_EVENTS]);
  const [secretOnce, setSecretOnce] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function loadData() {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const [{ data: eps }, { data: dels }] = await Promise.all([
      supabase.from("webhook_endpoints").select("id, url, description, events, is_active").order("created_at", { ascending: false }),
      supabase.from("webhook_deliveries").select("id, event_type, event_id, response_status, attempt_count, status, created_at").order("created_at", { ascending: false }).limit(30),
    ]);
    setEndpoints((eps as EndpointRow[]) || []);
    setDeliveries((dels as DeliveryRow[]) || []);
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setSecretOnce(null);
    const res = await fetch("/api/merchant/webhooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, description, events: selectedEvents, is_active: true }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMessage(json.error || "Gagal menyimpan webhook.");
      return;
    }
    setSecretOnce(json.webhook_secret || null);
    setMessage(json.warning || "Endpoint webhook berhasil ditambahkan.");
    setUrl("");
    setDescription("");
    loadData();
  }

  async function handleAction(action: "test" | "rotate_secret" | "delete", endpointId?: string) {
    const res = await fetch("/api/merchant/webhooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, endpointId }),
    });
    const json = await res.json();
    if (json.webhook_secret) setSecretOnce(json.webhook_secret);
    setMessage(json.warning || `Operasi ${action} selesai.`);
    loadData();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Webhook Settings</h1>
        <p className="text-sm text-slate-500">
          Terima notifikasi real-time bertanda tangan HMAC untuk transaksi, settlement, dan pencairan.
        </p>
      </div>

      {secretOnce && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs">
          <p className="font-semibold text-amber-900">Webhook Signing Secret (Simpan Sekarang):</p>
          <code className="mt-1 block rounded bg-white p-2 border font-mono">{secretOnce}</code>
        </div>
      )}

      {message && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900">
          {message}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Tambah Endpoint Webhook</CardTitle>
          <CardDescription>Wajib menggunakan HTTPS pada lingkungan produksi.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Webhook URL</Label>
                <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://tokoanda.com/api/webhook" required />
              </div>
              <div className="space-y-1.5">
                <Label>Deskripsi</Label>
                <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Server utama" />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {WEBHOOK_EVENTS.map((ev) => {
                const checked = selectedEvents.includes(ev);
                return (
                  <button
                    key={ev}
                    type="button"
                    onClick={() =>
                      setSelectedEvents((prev) =>
                        checked ? prev.filter((x) => x !== ev) : [...prev, ev]
                      )
                    }
                    className={`rounded-full border px-3 py-1 text-xs font-medium cursor-pointer ${
                      checked
                        ? "border-indigo-900 bg-indigo-900 text-white"
                        : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {ev}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <Button type="submit">
                <Plus className="h-4 w-4" />
                Simpan Endpoint
              </Button>
              <Button type="button" variant="outline" onClick={() => handleAction("test")}>
                <Send className="h-4 w-4" />
                Kirim Test Event
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Webhook className="h-5 w-5 text-indigo-900" />
            Endpoint Terdaftar
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {endpoints.length === 0 ? (
            <p className="text-sm text-slate-500">Belum ada endpoint webhook.</p>
          ) : (
            endpoints.map((ep) => (
              <div key={ep.id} className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 p-4 sm:flex-row sm:items-center">
                <div>
                  <p className="font-mono text-xs font-semibold text-slate-900">{ep.url}</p>
                  <p className="text-xs text-slate-500">{ep.events.length} event aktif</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => handleAction("rotate_secret", ep.id)}>
                    <RotateCw className="h-3.5 w-3.5" />
                    Rotate Secret
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => handleAction("delete", ep.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Delivery Log</CardTitle>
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
                {deliveries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-slate-500">Belum ada log pengiriman webhook.</td>
                  </tr>
                ) : (
                  deliveries.map((d) => (
                    <tr key={d.id}>
                      <td className="px-5 py-3 font-mono text-xs">{d.event_type}</td>
                      <td className="px-5 py-3 text-xs text-slate-500">{formatWIB(d.created_at)}</td>
                      <td className="px-5 py-3 text-xs">{d.response_status ?? "-"}</td>
                      <td className="px-5 py-3 text-xs">{d.attempt_count}</td>
                      <td className="px-5 py-3 text-right"><StatusBadge status={d.status} /></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
