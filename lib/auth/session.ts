import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { Profile } from "@/types/database";
import type { Merchant } from "@/types/merchant";

export interface AuthContext {
  userId: string;
  email: string;
  profile: Profile | null;
  merchant: Merchant | null;
  isAdmin: boolean;
}

export async function getAuthContext(): Promise<AuthContext | null> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return null;

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  const { data: merchant } = await supabase
    .from("merchants")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return {
    userId: user.id,
    email: user.email || "",
    profile: (profile as Profile) ?? null,
    merchant: (merchant as Merchant) ?? null,
    isAdmin: profile?.role === "admin",
  };
}

export async function writeAuditLog(params: {
  actorId?: string | null;
  merchantId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  details?: Record<string, unknown>;
}) {
  const admin = createAdminSupabaseClient();
  if (!admin) return;
  try {
    await admin.from("audit_logs").insert({
      actor_id: params.actorId ?? null,
      merchant_id: params.merchantId ?? null,
      action: params.action,
      resource_type: params.resourceType,
      resource_id: params.resourceId ?? null,
      ip_address: params.ipAddress ?? null,
      user_agent: params.userAgent ?? null,
      details: params.details ?? {},
    });
  } catch {
    // Non-blocking audit log failure shouldn't crash request handler
  }
}
