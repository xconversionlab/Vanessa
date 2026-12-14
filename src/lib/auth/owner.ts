import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

import { LEGACY_OWNER_EMAIL } from "./mode";

export const DEFAULT_OWNER_EMAIL = LEGACY_OWNER_EMAIL;

export interface ResolvedOwner {
  id: string;
  email: string;
  fullName: string | null;
}

type AdminClient = ReturnType<typeof createAdminClient>;

interface OtpVerifyClient {
  auth: {
    verifyOtp: (params: {
      token_hash: string;
      type: "magiclink";
    }) => Promise<{ data: { user: { id: string } | null }; error: { message: string } | null }>;
  };
}

let mintQueue: Promise<void> = Promise.resolve();

function withMintLock<T>(task: () => Promise<T>): Promise<T> {
  const next = mintQueue.then(task, task);
  mintQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function pickPrimaryUser(
  users: Array<{
    id: string;
    email?: string | null;
    created_at?: string;
    user_metadata?: Record<string, unknown>;
  }>
): ResolvedOwner | null {
  const ownerEmail = DEFAULT_OWNER_EMAIL.toLowerCase();
  const candidates = users
    .filter((u): u is typeof u & { email: string } => u.email?.trim().toLowerCase() === ownerEmail);

  const primary = candidates[0];
  if (!primary) return null;

  return {
    id: primary.id,
    email: primary.email,
    fullName: (primary.user_metadata?.full_name as string | undefined) ?? null,
  };
}

/**
 * Resolves the single workspace owner in Supabase Auth (`auth.users`),
 * automatically provisioning `owner@vanessa.local` when a fresh Supabase
 * project has no users yet. Preserves RLS (`auth.uid() = user_id`) without
 * requiring any login UI or manual user setup.
 */
export async function resolveWorkspaceOwner(
  admin: AdminClient
): Promise<{ owner: ResolvedOwner; error?: never } | { owner?: never; error: string }> {
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 20 });
  if (error) {
    return { error: "Unable to query Supabase Auth users." };
  }

  const existing = pickPrimaryUser(data.users);
  if (existing) {
    return { owner: existing };
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: DEFAULT_OWNER_EMAIL,
    email_confirm: true,
    user_metadata: { full_name: "Annie" },
  });

  if (created?.user?.email) {
    return {
      owner: {
        id: created.user.id,
        email: created.user.email,
        fullName: (created.user.user_metadata?.full_name as string | undefined) ?? null,
      },
    };
  }

  // Handle a concurrent first-request race where another request created the
  // default owner milliseconds earlier.
  const retry = await admin.auth.admin.listUsers({ page: 1, perPage: 20 });
  if (!retry.error) {
    const racedOwner = pickPrimaryUser(retry.data.users);
    if (racedOwner) {
      return { owner: racedOwner };
    }
  }

  return {
    error: createError?.message ?? "Unable to provision single-user workspace owner.",
  };
}

/**
 * Mints a standard Supabase Auth session for the single workspace owner so
 * server-side queries continue to run under the RLS-enforced anon client.
 * Serialized per isolate so concurrent cold requests never overwrite each
 * other's single-use magiclink token before `verifyOtp` completes.
 */
export async function mintOwnerSession(
  admin: AdminClient,
  verifyClient: OtpVerifyClient
): Promise<{ ok: true; owner: ResolvedOwner } | { ok: false; error: string }> {
  return withMintLock(async () => {
    const ownerResult = await resolveWorkspaceOwner(admin);
    if (!ownerResult.owner) {
      return { ok: false, error: ownerResult.error };
    }

    const { owner } = ownerResult;
    const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: owner.email,
    });

    const tokenHash = linkData?.properties?.hashed_token;
    if (linkError || !tokenHash) {
      return {
        ok: false,
        error: linkError?.message ?? "Missing verification token for owner session.",
      };
    }

    const { data: verified, error: verifyError } = await verifyClient.auth.verifyOtp({
      token_hash: tokenHash,
      type: "magiclink",
    });

    if (verifyError || !verified.user || verified.user.id !== owner.id) {
      return {
        ok: false,
        error: verifyError?.message ?? "Could not verify owner Supabase session.",
      };
    }

    return { ok: true, owner };
  });
}
