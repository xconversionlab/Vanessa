import "server-only";
import { createClient } from "@/lib/supabase/server";

export const WORKSPACE_OWNER_NAME = "Annie";

/**
 * Resolves the display name for AI prompts and outbound email templates,
 * falling back cleanly to Annie instead of generic placeholders.
 */
export function getWorkspaceOwnerName(user: {
  user_metadata?: Record<string, unknown>;
}): string {
  const raw =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "";
  if (!raw || raw.toLowerCase() === "owner") {
    return WORKSPACE_OWNER_NAME;
  }
  return raw;
}

/**
 * Returns the RLS-scoped Supabase server client and verified single-owner
 * user for Server Components and Server Actions. Middleware establishes and
 * refreshes the owner's Supabase session cookie transparently without any
 * login screen, preserving `auth.uid() = user_id` enforcement across all tables.
 */
export async function requireAuthenticatedUser(): Promise<{
  user: NonNullable<
    Awaited<ReturnType<Awaited<ReturnType<typeof createClient>>["auth"]["getUser"]>>["data"]["user"]
  >;
  supabase: Awaited<ReturnType<typeof createClient>>;
} | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return null;
    }

    return { user, supabase };
  } catch {
    return null;
  }
}
