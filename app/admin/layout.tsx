import { SidebarShell } from "@/components/dashboard/sidebar-shell";
import { getAuthContext } from "@/lib/auth/session";
import { getEnvMode } from "@/lib/utils";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getAuthContext();
  return (
    <SidebarShell
      businessName="PayNusa Platform Admin"
      userName={ctx?.profile?.full_name || "Administrator"}
      environment={getEnvMode()}
      isAdmin={true}
      isAdminView={true}
    >
      {children}
    </SidebarShell>
  );
}
