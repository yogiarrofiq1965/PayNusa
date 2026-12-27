"use client";

import { useEffect, useState, useMemo } from "react";
import { Plus, Loader2, RefreshCw, ExternalLink, Search } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useDebounce } from "@/lib/hooks/use-debounce";
import { formatIDR, formatWIB } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/dashboard/status-badge";

interface TxRow {
  id: string;
  reference_id: string;
  customer_name: string | null;
  amount: number;
  payment_method: string;
  provider_name: string;
  payment_url: string | null;
  status: string;
  created_at: string;
}

export default function TransactionsPage() {
  const [rows, setRows] = useState<TxRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [amount, setAmount] = useState("25000");
  const [customerName, setCustomerName] = useState("");
  const [description, setDescription] = useState("");
  const [method, setMethod] = useState<"QRIS" | "PAYMENT_LINK">("QRIS");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const debouncedSearch = useDebounce(searchQuery, 250);

  const filteredRows = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return rows.filter((tx) => {
      if (statusFilter !== "ALL" && tx.status.toUpperCase() !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        tx.reference_id.toLowerCase().includes(q) ||
        (tx.customer_name || "").toLowerCase().includes(q) ||
        tx.payment_method.toLowerCase().includes(q)
      );
    });
  }, [rows, debouncedSearch, statusFilter]);

  async function loadData() {
    setLoading(true);
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    const supabase = createClient();
    const { data } = await supabase
      .from("transactions")
      .select("id, reference_id, customer_name, amount, payment_method, provider_name, payment_url, status, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    setRows((data as TxRow[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    loadData();
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const channel = supabase
      .channel("transactions-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "transactions" },
        () => loadData()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function handleCreatePayment(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/merchant/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(amount),
          customer_name: customerName || undefined,
          description: description || undefined,
          payment_method: method,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Gagal membuat transaksi.");
      } else {
        setFeedback(
          data.provider_message
            ? `Transaksi ${data.data.reference_id} tercatat (PENDING). Catatan provider: ${data.provider_message}`
            : `Payment request ${data.data.reference_id} berhasil dibuat.`
        );
        setShowForm(false);
        setCustomerName("");
        setDescription("");
        loadData();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Transaksi</h1>
          <p className="text-sm text-slate-500">
            Status diperbarui real-time dari Supabase berdasarkan konfirmasi sah provider.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="h-4 w-4" />
            Muat Ulang
          </Button>
          <Button size="sm" onClick={() => setShowForm((s) => !s)}>
            <Plus className="h-4 w-4" />
            Buat Transaksi
          </Button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-900">
          {feedback}
        </div>
      )}

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>Buat Payment Request</CardTitle>
            <CardDescription>
              Membuat reference transaksi dan meminta payment session ke provider aktif.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreatePayment} className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nominal (IDR)</Label>
                <Input
                  type="number"
                  min={1000}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Metode Pembayaran</Label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as "QRIS" | "PAYMENT_LINK")}
                  className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="QRIS">QRIS Dinamis</option>
                  <option value="PAYMENT_LINK">Payment Link</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Nama Pelanggan</Label>
                <Input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Deskripsi</Label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Order #1024"
                />
              </div>
              <div className="flex gap-2 md:col-span-2">
                <Button type="submit" disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Kirim Permintaan Pembayaran
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                  Batal
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari Reference ID, nama pelanggan, atau metode..."
            className="pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="flex h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
        >
          <option value="ALL">Semua Status</option>
          <option value="PENDING">Pending</option>
          <option value="PAID">Paid</option>
          <option value="EXPIRED">Expired</option>
          <option value="FAILED">Failed</option>
        </select>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Reference ID</th>
                  <th className="px-5 py-3.5">Tanggal (WIB)</th>
                  <th className="px-5 py-3.5">Pelanggan</th>
                  <th className="px-5 py-3.5">Metode</th>
                  <th className="px-5 py-3.5">Provider</th>
                  <th className="px-5 py-3.5 text-right">Nominal</th>
                  <th className="px-5 py-3.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                      Memuat transaksi...
                    </td>
                  </tr>
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                      {rows.length === 0 ? "Belum ada transaksi." : "Tidak ada transaksi sesuai filter."}
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3.5 font-mono text-xs font-medium text-indigo-900">
                        <div className="flex items-center gap-2">
                          {tx.reference_id}
                          {tx.payment_url && (
                            <a href={tx.payment_url} target="_blank" rel="noreferrer" className="text-indigo-600">
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600">{formatWIB(tx.created_at)}</td>
                      <td className="px-5 py-3.5">{tx.customer_name || "-"}</td>
                      <td className="px-5 py-3.5 text-xs">{tx.payment_method}</td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">{tx.provider_name}</td>
                      <td className="px-5 py-3.5 text-right font-medium tabular-nums">{formatIDR(Number(tx.amount))}</td>
                      <td className="px-5 py-3.5 text-right"><StatusBadge status={tx.status} /></td>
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
