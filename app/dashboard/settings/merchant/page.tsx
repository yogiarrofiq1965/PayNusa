"use client";

import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/dashboard/status-badge";

export default function MerchantSettingsPage() {
  const [merchantId, setMerchantId] = useState<string | null>(null);
  const [status, setStatus] = useState("pending_verification");
  const [businessName, setBusinessName] = useState("");
  const [businessCategory, setBusinessCategory] = useState("");
  const [businessEmail, setBusinessEmail] = useState("");
  const [businessPhone, setBusinessPhone] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [schedule, setSchedule] = useState("daily");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      if (!isSupabaseConfigured()) return;
      const supabase = createClient();
      const { data: merchant } = await supabase
        .from("merchants")
        .select("*")
        .limit(1)
        .maybeSingle();
      if (!merchant) return;
      setMerchantId(merchant.id);
      setStatus(merchant.status);
      setBusinessName(merchant.business_name || "");
      setBusinessCategory(merchant.business_category || "");
      setBusinessEmail(merchant.business_email || "");
      setBusinessPhone(merchant.business_phone || "");
      setBusinessAddress(merchant.business_address || "");
      setWebsiteUrl(merchant.website_url || "");

      const { data: ms } = await supabase
        .from("merchant_settings")
        .select("settlement_schedule")
        .eq("merchant_id", merchant.id)
        .maybeSingle();
      if (ms?.settlement_schedule) setSchedule(ms.settlement_schedule);
    }
    load();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!merchantId) return;
    setSaving(true);
    setMsg(null);
    const supabase = createClient();
    const { error } = await supabase
      .from("merchants")
      .update({
        business_name: businessName,
        business_category: businessCategory,
        business_email: businessEmail,
        business_phone: businessPhone,
        business_address: businessAddress,
        website_url: websiteUrl,
      })
      .eq("id", merchantId);

    await supabase
      .from("merchant_settings")
      .update({ settlement_schedule: schedule })
      .eq("merchant_id", merchantId);

    setMsg(error ? error.message : "Pengaturan merchant berhasil disimpan.");
    setSaving(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Pengaturan Merchant
          </h1>
          <p className="text-sm text-slate-500">
            Informasi bisnis dan jadwal settlement merchant.
          </p>
        </div>
        <StatusBadge status={status} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profil Bisnis</CardTitle>
          <CardDescription>
            Status verifikasi identitas mengikuti persyaratan payment provider resmi sebelum mode Production diaktifkan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {msg && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900 md:col-span-2">
                {msg}
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Nama Bisnis / Toko</Label>
              <Input value={businessName} onChange={(e) => setBusinessName(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Kategori Usaha</Label>
              <Input value={businessCategory} onChange={(e) => setBusinessCategory(e.target.value)} placeholder="Contoh: Retail / F&B / Digital" />
            </div>
            <div className="space-y-1.5">
              <Label>Email Bisnis</Label>
              <Input type="email" value={businessEmail} onChange={(e) => setBusinessEmail(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>No. Telepon Bisnis</Label>
              <Input value={businessPhone} onChange={(e) => setBusinessPhone(e.target.value)} />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label>Alamat Bisnis</Label>
              <Input value={businessAddress} onChange={(e) => setBusinessAddress(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Website</Label>
              <Input value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://" />
            </div>
            <div className="space-y-1.5">
              <Label>Jadwal Settlement (WIB)</Label>
              <select
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="realtime">Real-time (jika didukung provider)</option>
                <option value="hourly_1">Setiap 1 jam</option>
                <option value="hourly_6">Setiap 6 jam</option>
                <option value="hourly_12">Setiap 12 jam</option>
                <option value="daily">Harian (23:00 WIB)</option>
                <option value="custom">Jadwal khusus</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Simpan Perubahan
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
