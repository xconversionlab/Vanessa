/** Public deployments must require authentication. Legacy owner mode is opt-in
 * and is only suitable behind a separate, trusted access-control boundary. */
export const LEGACY_OWNER_EMAIL = "owner@vanessa.local";

export function isPrivateOwnerMode(): boolean {
  return process.env.VANESSA_PRIVATE_OWNER_MODE === "true";
}

export function isSignupEnabled(): boolean {
  return !isPrivateOwnerMode() && process.env.VANESSA_ALLOW_SIGNUP === "true";
}

export function isWorkspaceUserAllowed(user: { email?: string | null }): boolean {
  return isPrivateOwnerMode() || user.email?.trim().toLowerCase() !== LEGACY_OWNER_EMAIL;
}

/** Only the operator-configured origin may receive authentication callbacks. */
export function getPublicAppOrigin(): string | null {
  try {
    const url = new URL(process.env.VANESSA_APP_URL ?? "");
    if (url.username || url.password || (url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) return null;
    return url.origin;
  } catch {
    return null;
  }
}
