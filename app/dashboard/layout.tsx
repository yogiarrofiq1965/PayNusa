import { SidebarShell } from "@/components/dashboard/sidebar-shell";
import { getAuthContext } from "@/lib/auth/session";
import { getEnvMode } from "@/lib/utils";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getAuthContext();
  const businessName = ctx?.merchant?.business_name || "NusaPay Merchant";
  const userName = ctx?.profile?.full_name || "Guest Preview";
  const environment = ctx?.merchant?.environment || getEnvMode();

  return (
    <SidebarShell
      businessName={businessName}
      userName={userName}
      environment={environment}
      isAdmin={ctx?.isAdmin ?? false}
      isAdminView={false}
    >
      {children}
    </SidebarShell>
  );
}
