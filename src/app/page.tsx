import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Root route. Vanessa has no marketing landing page in Phase 1 (single
 * user, browser-first tool) — it routes straight to the dashboard or login.
 */
export default async function RootPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  redirect(user ? "/dashboard" : "/login");
}
