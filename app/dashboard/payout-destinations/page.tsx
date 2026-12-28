"use client";

import { useEffect, useState } from "react";
import { Building2, Trash2, Loader2, ShieldCheck } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { SUPPORTED_BANKS, SUPPORTED_EWALLETS } from "@/types/merchant";
import { maskAccountNumber } from "@/lib/providers/payout-adapter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/dashboard/status-badge";

interface DestinationRow {
  id: string;
  method_type: "bank_transfer" | "ewallet";
  channel_code: string;
  channel_name: string;
  account_number: string;
  masked_account_number?: string | null;
  account_holder_name: string;
  is_verified: boolean;
  verification_status?: string | null;
  created_at: string;
}

export default function PayoutDestinationsPage() {
  const [rows, setRows] = useState<DestinationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [methodType, setMethodType] = useState<"bank_transfer" | "ewallet">("bank_transfer");
  const [channelCode, setChannelCode] = useState("BCA");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const channels = methodType === "bank_transfer" ? SUPPORTED_BANKS : SUPPORTED_EWALLETS;

  async function loadDestinations() {
    setLoading(true);
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    const supabase = createClient();
    const { data, error } = await supabase
      .from("payout_destinations")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      setMsg(`Gagal memuat tujuan pencairan: ${error.message}`);
    } else {
      setRows((data as DestinationRow[]) || []);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadDestinations();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!isSupabaseConfigured()) {
      setMsg("Supabase belum dikonfigurasi.");
      return;
    }
    setSaving(true);
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setMsg("Silakan login terlebih dahulu.");
        return;
      }
      const { data: merchant } = await supabase
        .from("merchants")
        .select("id")
        .eq("user_id", user.id)
        .limit(1)
        .single();
      if (!merchant) {
        setMsg("Merchant tidak ditemukan.");
        return;
      }

      const selected = channels.find((c) => c.code === channelCode);
      const { error } = await supabase.from("payout_destinations").insert({
        merchant_id: merchant.id,
        method_type: methodType,
        channel_code: channelCode,
        channel_name: selected?.name || channelCode,
        account_number: accountNumber,
        account_holder_name: accountHolderName,
        is_verified: false,
      });

      if (error) {
        setMsg(`Gagal menambahkan tujuan: ${error.message}`);
        return;
      }

      setMsg("Tujuan pencairan berhasil disimpan. Verifikasi final mengikuti prosedur mitra payout.");
      setAccountNumber("");
      setAccountHolderName("");
      loadDestinations();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from("payout_destinations").delete().eq("id", id);
    if (error) {
      setMsg(`Gagal menghapus tujuan: ${error.message}`);
      return;
    }
    loadDestinations();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Payout Destinations
        </h1>
        <p className="text-sm text-slate-500">
          Kelola rekening bank (BNI, BRI, BCA, Mandiri, dll.) dan e-wallet tujuan pencairan Anda.
        </p>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          NusaPay tidak pernah meminta atau menyimpan PIN ATM, password mobile banking, OTP, maupun kredensial login e-wallet. Nomor rekening ditampilkan dalam format tersamar (masked).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Tambah Tujuan Pencairan</CardTitle>
          <CardDescription>Daftarkan rekening bank atau e-wallet sesuai dukungan mitra payout.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAdd} className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {msg && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900 md:col-span-2">
                {msg}
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Tipe Tujuan</Label>
              <select
                value={methodType}
                onChange={(e) => {
                  const val = e.target.value as "bank_transfer" | "ewallet";
                  setMethodType(val);
                  setChannelCode(val === "bank_transfer" ? "BCA" : "DANA");
                }}
                className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="ewallet">E-Wallet</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>{methodType === "bank_transfer" ? "Bank" : "E-Wallet"}</Label>
              <select
                value={channelCode}
                onChange={(e) => setChannelCode(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              >
                {channels.map((ch) => (
                  <option key={ch.code} value={ch.code}>{ch.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Nomor Rekening / E-Wallet</Label>
              <Input
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
                placeholder="Contoh: 1234567890"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Nama Pemilik Rekening</Label>
              <Input
                value={accountHolderName}
                onChange={(e) => setAccountHolderName(e.target.value)}
                placeholder="Sesuai rekening / akun"
                required
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Simpan Tujuan Pencairan
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          <p className="text-sm text-slate-500">Memuat tujuan pencairan...</p>
        ) : rows.length === 0 ? (
          <Card className="md:col-span-2 lg:col-span-3">
            <CardContent className="py-10 text-center text-sm text-slate-500">
              Belum ada tujuan pencairan tersimpan.
            </CardContent>
          </Card>
        ) : (
          rows.map((d) => (
            <Card key={d.id}>
              <CardContent className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-900">
                      <Building2 className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{d.channel_code}</p>
                      <p className="text-xs text-slate-500">{d.method_type === "bank_transfer" ? "Bank" : "E-Wallet"}</p>
                    </div>
                  </div>
                  <StatusBadge status={d.is_verified ? "active" : "PENDING"} />
                </div>
                <div className="space-y-1 text-xs">
                  <p className="font-mono font-semibold text-slate-800">
                    {d.masked_account_number || maskAccountNumber(d.account_number)}
                  </p>
                  <p className="text-slate-600">{d.account_holder_name}</p>
                </div>
                <Button variant="destructive" size="sm" onClick={() => handleDelete(d.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </Button>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
