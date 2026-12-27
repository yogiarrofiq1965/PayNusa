import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "NusaPay — Platform Payment Gateway Modern",
    template: "%s | NusaPay",
  },
  description:
    "NusaPay membantu bisnis mengelola QRIS Statis & Dinamis, transaksi real-time, callback otomatis, settlement terjadwal, pencairan dana, dan REST API dalam satu dashboard cepat dan aman.",
  icons: {
    icon: "/icon.svg",
  },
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
