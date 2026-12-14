import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isPrivateOwnerMode, isWorkspaceUserAllowed } from "./mode";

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
    return isPrivateOwnerMode() ? WORKSPACE_OWNER_NAME : "Sales professional";
  }
  return raw;
}

/**
 * Returns the RLS-scoped client and verified user. Commercial mode rejects
 * sessions for the legacy shared owner; all CRM actions enforce this check.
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

    if (error || !user || !isWorkspaceUserAllowed(user)) {
      return null;
    }

    return { user, supabase };
  } catch {
    return null;
  }
}
