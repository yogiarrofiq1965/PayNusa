import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f5f7fb] px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-4xl font-bold text-indigo-900">404</p>
        <h1 className="mt-3 text-lg font-bold text-slate-900">
          Halaman Tidak Ditemukan
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Halaman NusaPay yang Anda cari tidak tersedia atau telah dipindahkan.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button asChild>
            <Link href="/dashboard">Ke Dashboard</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/">Beranda</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
