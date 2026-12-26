import { createClient } from "@supabase/supabase-js";

/**
 * Service-role Supabase client strictly for trusted server contexts
 * (API routes, webhooks, cron jobs, atomic ledger RPC calls).
 * NEVER import this file into any Client Component.
 */
export function createAdminSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    return null;
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
