export default function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f5f7fb]">
      <div className="flex flex-col items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-900 text-sm font-bold text-white shadow-sm animate-pulse">
          NP
        </div>
        <p className="text-xs font-medium text-slate-500">Memuat NusaPay...</p>
      </div>
    </div>
  );
}
