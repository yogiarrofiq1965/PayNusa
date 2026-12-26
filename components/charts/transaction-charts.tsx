"use client";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export interface DailyChartPoint {
  date: string;
  volume: number;
  revenue: number;
  withdrawals: number;
}

export interface MethodChartPoint {
  name: string;
  value: number;
}

const COLORS = ["#312e81", "#4f46e5", "#0ea5e9", "#10b981"];

export function TransactionCharts({
  dailyData,
  methodData,
}: {
  dailyData: DailyChartPoint[];
  methodData: MethodChartPoint[];
}) {
  const hasData = dailyData.length > 0;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Grafik Transaksi & Pendapatan Harian</CardTitle>
          <CardDescription>
            Data aktual dari database Supabase (IDR)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {hasData ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Pendapatan (Rp)"
                    stroke="#312e81"
                    fill="#c7d2fe"
                  />
                  <Area
                    type="monotone"
                    dataKey="withdrawals"
                    name="Pencairan (Rp)"
                    stroke="#10b981"
                    fill="#a7f3d0"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-center">
              <div className="max-w-sm px-4">
                <p className="text-sm font-medium text-slate-700">
                  Belum ada data transaksi harian
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Grafik akan terisi otomatis saat transaksi terkonfirmasi dari payment provider masuk ke database Supabase.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Metode Pembayaran</CardTitle>
          <CardDescription>Distribusi transaksi berhasil</CardDescription>
        </CardHeader>
        <CardContent>
          {methodData.length > 0 ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={methodData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label
                  >
                    {methodData.map((_, idx) => (
                      <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-center">
              <p className="px-4 text-xs text-slate-500">
                Statistik metode pembayaran akan muncul setelah ada transaksi.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-3">
        <CardHeader>
          <CardTitle>Ringkasan Volume Transaksi vs Pencairan</CardTitle>
          <CardDescription>Perbandingan harian</CardDescription>
        </CardHeader>
        <CardContent>
          {hasData ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="volume" name="Volume Transaksi" fill="#312e81" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="withdrawals" name="Pencairan" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500">
              Tidak ada data palsu pada sistem. Hubungkan Supabase & payment provider untuk melihat volume aktual.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
