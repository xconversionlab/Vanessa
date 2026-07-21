import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Service-role Supabase client. Bypasses RLS entirely.
 * SERVER-ONLY — the `server-only` import above makes any accidental client
 * bundle reference a build-time error (Section 17.9: secrets never in a
 * file importable by a Client Component).
 *
 * Use ONLY for:
 *  - Vercel Cron routes (src/app/api/cron/*) that operate across a user's
 *    data on their behalf on a schedule, where there is no request-bound
 *    auth session to use instead.
 *  - Webhook handlers (src/app/api/webhooks/*) verifying a third-party
 *    signature rather than a user session (Resend, n8n).
 *
 * Every other read/write goes through server.ts so RLS stays the
 * enforcement boundary, per Section 9.2.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. " +
        "This client must only be constructed in a server-only context."
    );
  }

  return createSupabaseClient<Database>(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
