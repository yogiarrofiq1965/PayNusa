"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ArrowLeftRight,
  CreditCard,
  QrCode,
  CalendarClock,
  Wallet,
  KeyRound,
  Webhook,
  Store,
  User,
  ShieldCheck,
  HelpCircle,
  ShieldAlert,
  LogOut,
  Menu,
  X,
  Bell,
  Building2,
  FlaskConical,
  Scale,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { StatusBadge } from "./status-badge";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MERCHANT_NAV: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Balance & Settlement", href: "/dashboard/balance", icon: Scale },
  { label: "Transaksi", href: "/dashboard/transactions", icon: ArrowLeftRight },
  { label: "Metode Pembayaran", href: "/dashboard/payment-methods", icon: CreditCard },
  { label: "QRIS Management", href: "/dashboard/qris", icon: QrCode },
  { label: "Settlement", href: "/dashboard/settlement", icon: CalendarClock },
  { label: "Payout Destinations", href: "/dashboard/payout-destinations", icon: Building2 },
  { label: "Withdraw / Pencairan", href: "/dashboard/withdrawals", icon: Wallet },
  { label: "API Settings", href: "/dashboard/api-settings", icon: KeyRound },
  { label: "Webhook Settings", href: "/dashboard/webhooks", icon: Webhook },
  { label: "Pengaturan Merchant", href: "/dashboard/settings/merchant", icon: Store },
  { label: "Profil", href: "/dashboard/settings/profile", icon: User },
  { label: "Keamanan & PIN", href: "/dashboard/settings/security", icon: ShieldCheck },
  { label: "NusaPay Playground", href: "/playground", icon: FlaskConical },
  { label: "Pusat Bantuan", href: "/dashboard/help", icon: HelpCircle },
];

const ADMIN_NAV: NavItem[] = [
  { label: "Admin Overview", href: "/admin", icon: ShieldAlert },
  { label: "Users & Merchant", href: "/admin/users", icon: User },
  { label: "Semua Transaksi", href: "/admin/transactions", icon: ArrowLeftRight },
  { label: "Semua Settlement", href: "/admin/settlements", icon: CalendarClock },
  { label: "Semua Pencairan", href: "/admin/withdrawals", icon: Wallet },
  { label: "Laporan Pendapatan", href: "/admin/reports", icon: LayoutDashboard },
];

export function SidebarShell({
  children,
  businessName,
  userName,
  environment = "sandbox",
  isAdmin = false,
  isAdminView = false,
}: {
  children: React.ReactNode;
  businessName: string;
  userName: string;
  environment?: "sandbox" | "production";
  isAdmin?: boolean;
  isAdminView?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = isAdminView ? ADMIN_NAV : MERCHANT_NAV;

  async function handleLogout() {
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await supabase.auth.signOut();
    }
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-[#f5f7fb]">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-900 text-white font-bold text-sm shadow-sm">
              NP
            </div>
            <div>
              <span className="block text-base font-bold leading-none text-indigo-950">
                NusaPay
              </span>
              <span className="text-[11px] text-slate-500">
                {isAdminView ? "Admin Console" : "Merchant Panel"}
              </span>
            </div>
          </Link>
          <button
            className="rounded-md p-1 text-slate-500 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" &&
                item.href !== "/admin" &&
                pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-indigo-900 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}

          {isAdmin && (
            <div className="mt-4 border-t border-slate-100 pt-4">
              <Link
                href={isAdminView ? "/dashboard" : "/admin"}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-lg border border-indigo-100 bg-indigo-50/70 px-3 py-2.5 text-sm font-medium text-indigo-900 hover:bg-indigo-100/70"
              >
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>{isAdminView ? "Ke Panel Merchant" : "Admin Dashboard"}</span>
              </Link>
            </div>
          )}
        </nav>

        <div className="border-t border-slate-100 p-3">
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">
                {businessName}
              </p>
              <p className="hidden text-xs text-slate-500 sm:block">
                Zona waktu tampilan: Asia/Jakarta (WIB)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <StatusBadge status={environment} />
            <Link
              href="/dashboard/transactions"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="Notifikasi"
            >
              <Bell className="h-4 w-4" />
            </Link>
            <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 sm:flex">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-900">
                {userName.slice(0, 2).toUpperCase()}
              </div>
              <span className="max-w-[140px] truncate text-sm font-medium text-slate-700">
                {userName}
              </span>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
