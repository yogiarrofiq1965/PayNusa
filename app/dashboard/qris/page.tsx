"use client";

import { useEffect, useState } from "react";
import { Upload, Trash2, QrCode, AlertTriangle, Loader2, Eye } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/dashboard/status-badge";

interface QrisItem {
  id: string;
  merchant_id: string;
  display_name: string;
  store_name: string;
  qris_type: "uploaded_static" | "provider_dynamic";
  image_url: string | null;
  storage_path: string | null;
  is_active: boolean;
  is_primary: boolean;
  created_at: string;
}

export default function QrisManagementPage() {
  const [items, setItems] = useState<QrisItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [qrisType, setQrisType] = useState<"uploaded_static" | "provider_dynamic">("uploaded_static");
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  async function loadQris() {
    setLoading(true);
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    const supabase = createClient();
    const { data } = await supabase
      .from("uploaded_qris")
      .select("*")
      .order("created_at", { ascending: false });
    setItems((data as QrisItem[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    loadQris();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (!isSupabaseConfigured()) {
      setMessage("Supabase belum dikonfigurasi.");
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setMessage("Silakan login terlebih dahulu.");
        return;
      }
      const { data: merchant } = await supabase
        .from("merchants")
        .select("id")
        .eq("user_id", user.id)
        .limit(1)
        .single();

      if (!merchant) {
        setMessage("Data merchant tidak ditemukan.");
        return;
      }

      let imageUrl: string | null = null;
      let storagePath: string | null = null;

      if (file) {
        const ext = file.name.split(".").pop() || "png";
        storagePath = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from("qris-images")
          .upload(storagePath, file, { upsert: true });
        if (uploadErr) {
          setMessage(`Gagal unggah gambar QRIS: ${uploadErr.message}`);
          return;
        }
        const { data: pub } = supabase.storage
          .from("qris-images")
          .getPublicUrl(storagePath);
        imageUrl = pub.publicUrl;
      }

      const { error } = await supabase.from("uploaded_qris").insert({
        merchant_id: merchant.id,
        display_name: displayName,
        store_name: storeName,
        qris_type: qrisType,
        image_url: imageUrl,
        storage_path: storagePath,
        is_active: true,
        is_primary: items.length === 0,
      });

      if (error) {
        setMessage(`Gagal menyimpan QRIS: ${error.message}`);
        return;
      }

      setMessage("QRIS berhasil ditambahkan.");
      setDisplayName("");
      setStoreName("");
      setFile(null);
      loadQris();
    } finally {
      setUploading(false);
    }
  }

  async function toggleActive(item: QrisItem) {
    const supabase = createClient();
    await supabase
      .from("uploaded_qris")
      .update({ is_active: !item.is_active })
      .eq("id", item.id);
    loadQris();
  }

  async function handleDelete(item: QrisItem) {
    const supabase = createClient();
    if (item.storage_path) {
      await supabase.storage.from("qris-images").remove([item.storage_path]);
    }
    await supabase.from("uploaded_qris").delete().eq("id", item.id);
    loadQris();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          QRIS Management
        </h1>
        <p className="text-sm text-slate-500">
          Kelola identitas QRIS toko (contoh: Yogi Store, Mie Dower, Toko Digital).
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div className="space-y-1 text-xs">
          <p className="font-semibold text-sm">Catatan Penting QRIS Statis vs Dinamis</p>
          <p>
            QRIS statis yang diunggah sendiri <strong>tidak otomatis mengirimkan notifikasi pembayaran</strong> ke website. Sistem tidak pernah menandai pembayaran berhasil hanya dari screenshot/bukti transfer. Untuk transaksi otomatis, gunakan <strong>Provider-generated Dynamic QRIS</strong> yang terhubung dengan webhook resmi acquirer.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Tambah QRIS Merchant</CardTitle>
          <CardDescription>
            Unggah gambar QRIS statis milik Anda atau daftarkan koneksi provider QRIS dinamis.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {message && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900 md:col-span-2">
                {message}
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Nama Merchant QRIS</Label>
              <Input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Contoh: Yogi Store"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Nama Toko / Bisnis</Label>
              <Input
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Contoh: Mie Dower"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Jenis Integrasi QRIS</Label>
              <select
                value={qrisType}
                onChange={(e) => setQrisType(e.target.value as "uploaded_static" | "provider_dynamic")}
                className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="uploaded_static">Uploaded QRIS (Statis Milik Sendiri)</option>
                <option value="provider_dynamic">Provider-Generated QRIS (Dinamis via API)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Gambar QRIS (PNG/JPG/WEBP, maks 5MB)</Label>
              <Input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" disabled={uploading}>
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                Simpan QRIS
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          <p className="text-sm text-slate-500">Memuat daftar QRIS...</p>
        ) : items.length === 0 ? (
          <Card className="md:col-span-2 lg:col-span-3">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <QrCode className="h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">Belum ada QRIS tersimpan</p>
              <p className="text-xs text-slate-500">Tambahkan QRIS toko Anda melalui formulir di atas.</p>
            </CardContent>
          </Card>
        ) : (
          items.map((item) => (
            <Card key={item.id}>
              <CardContent className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-slate-900">{item.display_name}</h3>
                    <p className="text-xs text-slate-500">{item.store_name}</p>
                  </div>
                  <StatusBadge status={item.is_active ? "active" : "EXPIRED"} />
                </div>

                {item.image_url ? (
                  <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2">
                    <img
                      src={item.image_url}
                      alt={item.display_name}
                      className="mx-auto max-h-48 rounded object-contain"
                    />
                  </div>
                ) : (
                  <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500">
                    {item.qris_type === "provider_dynamic"
                      ? "Generated via API Provider"
                      : "Belum ada gambar QRIS"}
                  </div>
                )}

                <div className="text-xs text-slate-500">
                  Tipe: {item.qris_type === "provider_dynamic" ? "QRIS Dinamis (API)" : "QRIS Statis (Upload)"}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => toggleActive(item)}>
                    {item.is_active ? "Nonaktifkan" : "Aktifkan"}
                  </Button>
                  {item.image_url && (
                    <Button variant="outline" size="sm" onClick={() => setPreviewUrl(item.image_url)}>
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </Button>
                  )}
                  <Button variant="destructive" size="sm" onClick={() => handleDelete(item)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div className="max-w-md rounded-xl bg-white p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <img src={previewUrl} alt="Preview QRIS" className="max-h-[70vh] w-auto rounded" />
            <Button className="mt-3 w-full" onClick={() => setPreviewUrl(null)}>
              Tutup Preview
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
