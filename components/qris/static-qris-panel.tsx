"use client";

import { useEffect, useState } from "react";
import { Upload, Trash2, QrCode, AlertTriangle, Loader2, Eye, Pencil, Code2 } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/dashboard/status-badge";

interface StaticQrisItem {
  id: string;
  merchant_id: string;
  display_name: string;
  store_name: string;
  qris_type: "uploaded_static" | "provider_dynamic";
  qris_category?: "static" | "dynamic";
  image_url: string | null;
  storage_path: string | null;
  is_active: boolean;
  is_primary: boolean;
  created_at: string;
}

export function StaticQrisPanel() {
  const [items, setItems] = useState<StaticQrisItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [editing, setEditing] = useState<StaticQrisItem | null>(null);
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editStoreName, setEditStoreName] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  async function loadQris() {
    setLoading(true);
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    const supabase = createClient();
    // Strictly query ONLY static QRIS records
    const { data, error } = await supabase
      .from("uploaded_qris")
      .select("*")
      .eq("qris_type", "uploaded_static")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage(`Gagal memuat QRIS Statis: ${error.message}`);
    } else {
      setItems((data as StaticQrisItem[]) || []);
    }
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
          setMessage(`Gagal unggah gambar QRIS Statis: ${uploadErr.message}`);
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
        qris_type: "uploaded_static",
        qris_category: "static",
        image_url: imageUrl,
        storage_path: storagePath,
        is_active: true,
        is_primary: items.length === 0,
      });

      if (error) {
        setMessage(`Gagal menyimpan QRIS Statis: ${error.message}`);
        return;
      }

      setMessage("QRIS Statis berhasil ditambahkan.");
      setDisplayName("");
      setStoreName("");
      setFile(null);
      loadQris();
    } finally {
      setUploading(false);
    }
  }

  async function toggleActive(item: StaticQrisItem) {
    setMessage(null);
    const supabase = createClient();
    const { error } = await supabase
      .from("uploaded_qris")
      .update({ is_active: !item.is_active })
      .eq("id", item.id)
      .eq("qris_type", "uploaded_static");
    if (error) {
      setMessage(`Gagal mengubah status QRIS Statis: ${error.message}`);
      return;
    }
    loadQris();
  }

  async function handleDelete(item: StaticQrisItem) {
    setMessage(null);
    const supabase = createClient();
    const { error } = await supabase
      .from("uploaded_qris")
      .delete()
      .eq("id", item.id)
      .eq("qris_type", "uploaded_static");
    if (error) {
      setMessage(`Gagal menghapus QRIS Statis: ${error.message}`);
      return;
    }
    if (item.storage_path) {
      await supabase.storage.from("qris-images").remove([item.storage_path]);
    }
    setMessage("QRIS Statis berhasil dihapus.");
    loadQris();
  }

  function openEdit(item: StaticQrisItem) {
    setEditing(item);
    setEditDisplayName(item.display_name);
    setEditStoreName(item.store_name);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    setMessage(null);
    const supabase = createClient();
    const { error } = await supabase
      .from("uploaded_qris")
      .update({
        display_name: editDisplayName.trim(),
        store_name: editStoreName.trim(),
      })
      .eq("id", editing.id)
      .eq("qris_type", "uploaded_static");
    setSavingEdit(false);
    if (error) {
      setMessage(`Gagal memperbarui QRIS Statis: ${error.message}`);
      return;
    }
    setEditing(null);
    setMessage("Informasi QRIS Statis berhasil diperbarui.");
    loadQris();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <div className="space-y-1">
          <p className="font-semibold text-sm">Kategori: QRIS Statis</p>
          <p>
            Daftar ini hanya memuat <strong>QRIS Statis</strong> yang diunggah merchant dan terpisah penuh dari QRIS Dinamis. QRIS statis tidak otomatis mengirim callback pembayaran ke website — untuk notifikasi otomatis, gunakan tab <strong>QRIS Dinamis</strong>.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Tambah QRIS Statis</CardTitle>
          <CardDescription>
            Unggah gambar QRIS statis milik toko Anda (PNG/JPG/WEBP, maks. 5MB).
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
            <div className="space-y-1.5 md:col-span-2">
              <Label>Gambar QRIS Statis (PNG/JPG/WEBP, maks 5MB)</Label>
              <Input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" disabled={uploading}>
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                Simpan QRIS Statis
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          <p className="text-sm text-slate-500">Memuat daftar QRIS Statis...</p>
        ) : items.length === 0 ? (
          <Card className="md:col-span-2 lg:col-span-3">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <QrCode className="h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">Belum ada QRIS Statis tersimpan</p>
              <p className="text-xs text-slate-500">Tambahkan gambar QRIS Statis toko Anda melalui formulir di atas.</p>
            </CardContent>
          </Card>
        ) : (
          items.map((item) => (
            <Card key={item.id}>
              <CardContent className="space-y-4 p-5">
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
                    Belum ada gambar QRIS
                  </div>
                )}

                <div className="text-xs text-slate-500">Kategori: QRIS Statis (Upload)</div>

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
                  <Button variant="outline" size="sm" onClick={() => openEdit(item)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button variant="destructive" size="sm" onClick={() => handleDelete(item)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setEditing(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900">Edit Informasi QRIS Statis</h3>
            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div className="space-y-1">
                <Label>Nama QRIS</Label>
                <Input
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Nama Toko / Merchant</Label>
                <Input
                  value={editStoreName}
                  onChange={(e) => setEditStoreName(e.target.value)}
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                  Batal
                </Button>
                <Button type="submit" disabled={savingEdit}>
                  {savingEdit && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Code2 className="h-4 w-4 text-indigo-900" />
            Integrasi API QRIS Statis
          </CardTitle>
          <CardDescription>
            Ambil URL gambar QRIS statis milik merchant Anda dari server backend website merchant.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs text-indigo-100">
{`GET /api/v1/static-qris
Headers:
  X-API-Key: np_test_...

// Response:
{
  "success": true,
  "data": [
    {
      "id": "...",
      "display_name": "Yogi Store",
      "store_name": "Mie Dower",
      "image_url": "https://.../qris-images/...",
      "is_active": true
    }
  ]
}`}
          </pre>
        </CardContent>
      </Card>

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div className="max-w-md rounded-xl bg-white p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <img src={previewUrl} alt="Preview QRIS Statis" className="max-h-[70vh] w-auto rounded" />
            <Button className="mt-3 w-full" onClick={() => setPreviewUrl(null)}>
              Tutup Preview
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
