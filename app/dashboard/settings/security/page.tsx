"use client";

import { useState } from "react";
import { ShieldCheck, Loader2, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function SecuritySettingsPage() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function handleSavePin(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/security/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          currentPin: currentPin || undefined,
          newPin,
          confirmPin,
        }),
      });
      const json = await res.json();
      setMsg({ ok: res.ok, text: json.message || json.error || "Selesai." });
      if (res.ok) {
        setCurrentPassword("");
        setCurrentPin("");
        setNewPin("");
        setConfirmPin("");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Keamanan & PIN Transaksi
        </h1>
        <p className="text-sm text-slate-500">
          Atur PIN keamanan 6 digit khusus platform PayNusa untuk melindungi pencairan dana.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Jangan pernah menggunakan atau memasukkan PIN ATM, mobile banking, DANA, GoPay, OVO, atau OTP di sini. PIN disimpan dalam bentuk hash bcrypt dan akan terkunci otomatis selama 15 menit setelah 5 kali percobaan gagal.
        </p>
      </div>

      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-900" />
            Atur / Ubah PIN Transaksi
          </CardTitle>
          <CardDescription>
            Masukkan password akun Anda saat ini sebagai autentikasi tambahan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSavePin} className="space-y-4">
            {msg && (
              <div
                className={`rounded-lg border p-3 text-xs ${
                  msg.ok
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                {msg.text}
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Password Akun Saat Ini</Label>
              <Input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>PIN Lama (kosongkan jika baru pertama kali membuat)</Label>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>PIN Baru (6 digit angka)</Label>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Konfirmasi PIN Baru</Label>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                required
              />
            </div>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Simpan PIN Keamanan
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
