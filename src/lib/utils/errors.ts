/**
 * Shared Server Action result type (Master Spec Section 10.1).
 * Every Server Action in the app returns ActionResult<T> so the UI can
 * handle success/failure uniformly without try/catch scattered everywhere.
 */
export type ErrorCode =
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "AI_ERROR"
  | "DATABASE_ERROR"
  | "RATE_LIMIT"
  | "UNKNOWN";

export type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; code: ErrorCode };

export function ok<T>(data: T): ActionResult<T> {
  return { success: true, data };
}

export function fail<T = never>(
  error: string,
  code: ErrorCode = "UNKNOWN"
): ActionResult<T> {
  return { success: false, error, code };
}

/**
 * Maps a Supabase auth error message to a stable, user-safe message.
 * Supabase's raw error strings aren't meant for end users and shift
 * between SDK versions, so we normalize the common cases here.
 */
export function mapAuthError(message: string): string {
  const normalized = message.toLowerCase();
  if (normalized.includes("invalid login credentials")) {
    return "That email or password isn't right. Try again.";
  }
  if (normalized.includes("user already registered")) {
    return "An account with that email already exists. Try logging in instead.";
  }
  if (normalized.includes("email not confirmed")) {
    return "Confirm your email before logging in — check your inbox.";
  }
  if (normalized.includes("password")) {
    return message;
  }
  return "Something went wrong. Please try again.";
}
