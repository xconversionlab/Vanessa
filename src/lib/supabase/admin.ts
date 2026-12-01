import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Service-role Supabase client. Bypasses RLS entirely.
 * SERVER-ONLY — the `server-only` import above makes any accidental client
 * bundle reference a build-time error.
 *
 * Use ONLY for:
 *  - Server-side single-owner workspace session resolution (`src/lib/auth/owner.ts`)
 *    so Server Actions and Server Components continue enforcing RLS (`auth.uid()`).
 *  - Vercel Cron routes (`src/app/api/cron/*`) that process queued jobs on a
 *    schedule without a request-bound user session.
 *  - Webhook handlers (`src/app/api/webhooks/*`) verifying third-party
 *    cryptographic signatures (Resend / Svix).
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "Supabase admin environment variables (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) are not configured."
    );
  }

  return createSupabaseClient<Database>(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
