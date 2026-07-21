"use client";

/**
 * Browser Supabase client. Used only inside Client Components that need
 * live/interactive Supabase access (e.g. auth form submission, realtime
 * subscriptions in later modules). Server Components and Server Actions use
 * src/lib/supabase/server.ts instead — see Section 17.1 (one client per
 * execution context, never mixed).
 */
import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY. " +
        "Copy .env.example to .env.local and fill in your Supabase project credentials."
    );
  }

  return createBrowserClient<Database>(url, anonKey);
}
