"use server";

import { createClient } from "@/lib/supabase/server";
import { loginSchema, signUpSchema } from "@/lib/validators/auth";
import { ok, fail, mapAuthError, type ActionResult } from "@/lib/utils/errors";

/**
 * Auth Server Actions. These are the only entry points that touch
 * supabase.auth from the app — Client Components call these, never
 * supabase-js auth methods directly, so validation (Zod) and error
 * normalization stay in one place (Section 17.1: no duplicated logic).
 */

export async function signUpAction(
  input: unknown
): Promise<ActionResult<{ needsEmailConfirmation: boolean }>> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Invalid input",
      "VALIDATION_ERROR"
    );
  }

  const supabase = await createClient();
  const { email, password, fullName } = parsed.data;

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/callback`,
    },
  });

  if (error) {
    return fail(mapAuthError(error.message), "UNAUTHORIZED");
  }

  // Supabase returns a user with no session when email confirmation is
  // required — that's the signal we surface to the UI rather than
  // guessing from project settings.
  const needsEmailConfirmation = data.user !== null && data.session === null;

  return ok({ needsEmailConfirmation });
}

export async function loginAction(input: unknown): Promise<ActionResult<null>> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Invalid input",
      "VALIDATION_ERROR"
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    return fail(mapAuthError(error.message), "UNAUTHORIZED");
  }

  return ok(null);
}

export async function logoutAction(): Promise<ActionResult<null>> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    return fail("Couldn't log out. Try again.", "UNKNOWN");
  }

  return ok(null);
}

export async function getCurrentUserAction(): Promise<
  ActionResult<{ id: string; email: string; fullName: string | null }>
> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return fail("Not logged in", "UNAUTHORIZED");
  }

  return ok({
    id: user.id,
    email: user.email ?? "",
    fullName: (user.user_metadata?.full_name as string | undefined) ?? null,
  });
}
