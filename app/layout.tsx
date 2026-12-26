import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PayNusa — Platform Payment Gateway Modern",
  description:
    "Kelola QRIS, transaksi real-time, settlement otomatis, pencairan dana, API merchant, dan webhook dalam satu dashboard sederhana.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[#f5f7fb] text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
