"use client";

import { useEffect, useState } from "react";
import { HelpCircle, Send, Loader2 } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { formatWIB } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusBadge } from "@/components/dashboard/status-badge";

interface TicketRow {
  id: string;
  subject: string;
  category: string;
  status: string;
  created_at: string;
}

export default function HelpCenterPage() {
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("general");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function loadTickets() {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const { data } = await supabase
      .from("support_tickets")
      .select("id, subject, category, status, created_at")
      .order("created_at", { ascending: false });
    setTickets((data as TicketRow[]) || []);
  }

  useEffect(() => {
    loadTickets();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isSupabaseConfigured()) {
      setFeedback("Supabase belum dikonfigurasi.");
      return;
    }
    setSending(true);
    setFeedback(null);
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setFeedback("Silakan login terlebih dahulu.");
      setSending(false);
      return;
    }
    const { data: merchant } = await supabase.from("merchants").select("id").eq("user_id", user.id).limit(1).maybeSingle();
    const { error } = await supabase.from("support_tickets").insert({
      user_id: user.id,
      merchant_id: merchant?.id || null,
      subject,
      category,
      message,
    });
    if (error) {
      setFeedback(error.message);
    } else {
      setFeedback("Tiket bantuan berhasil dikirim.");
      setSubject("");
      setMessage("");
      loadTickets();
    }
    setSending(false);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Pusat Bantuan</h1>
        <p className="text-sm text-slate-500">Kirim tiket bantuan ke tim PayNusa untuk kendala transaksi, QRIS, API, atau pencairan.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-indigo-900" />
              Buat Tiket Bantuan
            </CardTitle>
            <CardDescription>Tim kami akan membalas melalui panel tiket.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {feedback && <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900">{feedback}</div>}
              <div className="space-y-1.5">
                <Label>Subjek</Label>
                <Input value={subject} onChange={(e) => setSubject(e.target.value)} required placeholder="Contoh: Pertanyaan settlement" />
              </div>
              <div className="space-y-1.5">
                <Label>Kategori</Label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                  <option value="general">Umum</option>
                  <option value="payment">Pembayaran</option>
                  <option value="qris">QRIS</option>
                  <option value="settlement">Settlement</option>
                  <option value="withdrawal">Pencairan</option>
                  <option value="api">API & Webhook</option>
                  <option value="security">Keamanan</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Pesan</Label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                  rows={4}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  placeholder="Jelaskan kendala Anda..."
                />
              </div>
              <Button type="submit" disabled={sending}>
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Kirim Tiket
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Riwayat Tiket Anda</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {tickets.length === 0 ? (
              <p className="text-sm text-slate-500">Belum ada tiket bantuan.</p>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{t.subject}</p>
                    <p className="text-xs text-slate-500">{t.category} • {formatWIB(t.created_at)}</p>
                  </div>
                  <StatusBadge status={t.status} />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
