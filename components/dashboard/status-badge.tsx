import { cn } from "@/lib/utils";

const badgeStyles: Record<string, string> = {
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
  SUCCESS: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  COMPLETED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  DELIVERED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  Pending: "bg-amber-50 text-amber-700 border-amber-200",
  PROCESSING: "bg-blue-50 text-blue-700 border-blue-200",
  Processing: "bg-blue-50 text-blue-700 border-blue-200",
  SCHEDULED: "bg-indigo-50 text-indigo-700 border-indigo-200",
  RETRYING: "bg-amber-50 text-amber-700 border-amber-200",
  Retrying: "bg-amber-50 text-amber-700 border-amber-200",
  pending_verification: "bg-amber-50 text-amber-700 border-amber-200",
  EXPIRED: "bg-slate-100 text-slate-600 border-slate-200",
  Expired: "bg-slate-100 text-slate-600 border-slate-200",
  Cancelled: "bg-slate-100 text-slate-600 border-slate-200",
  FAILED: "bg-rose-50 text-rose-700 border-rose-200",
  Failed: "bg-rose-50 text-rose-700 border-rose-200",
  REFUNDED: "bg-purple-50 text-purple-700 border-purple-200",
  DISPUTED: "bg-rose-50 text-rose-700 border-rose-200",
  suspended: "bg-rose-50 text-rose-700 border-rose-200",
  sandbox: "bg-amber-50 text-amber-800 border-amber-200",
  production: "bg-emerald-50 text-emerald-800 border-emerald-200",
};

export function StatusBadge({ status }: { status: string }) {
  const style =
    badgeStyles[status] || "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        style
      )}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}
