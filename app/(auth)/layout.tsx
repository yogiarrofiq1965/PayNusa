import Link from "next/link";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f5f7fb] px-4 py-12">
      <Link href="/" className="mb-8 flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-900 text-sm font-bold text-white shadow-sm">
          NP
        </div>
        <span className="text-xl font-bold tracking-tight text-indigo-950">
          NusaPay
        </span>
      </Link>
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
