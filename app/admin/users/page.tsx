import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { formatWIB } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/dashboard/status-badge";

export default async function AdminUsersPage() {
  const admin = createAdminSupabaseClient();
  const { data: merchants } = admin
    ? await admin
        .from("merchants")
        .select("id, merchant_code, business_name, business_email, status, environment, created_at")
        .order("created_at", { ascending: false })
        .limit(100)
    : { data: [] };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Users & Merchants</h1>
      <Card>
        <CardHeader><CardTitle>Daftar Merchant</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Kode</th>
                  <th className="px-5 py-3">Bisnis</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Env</th>
                  <th className="px-5 py-3">Terdaftar (WIB)</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(merchants || []).length === 0 ? (
                  <tr><td colSpan={6} className="px-5 py-8 text-center text-slate-500">Belum ada merchant terdaftar.</td></tr>
                ) : (
                  (merchants || []).map((m) => (
                    <tr key={m.id}>
                      <td className="px-5 py-3 font-mono text-xs">{m.merchant_code}</td>
                      <td className="px-5 py-3 font-medium">{m.business_name}</td>
                      <td className="px-5 py-3 text-xs">{m.business_email || "-"}</td>
                      <td className="px-5 py-3"><StatusBadge status={m.environment} /></td>
                      <td className="px-5 py-3 text-xs text-slate-500">{formatWIB(m.created_at)}</td>
                      <td className="px-5 py-3 text-right"><StatusBadge status={m.status} /></td>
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
