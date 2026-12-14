import { afterEach, describe, expect, it, vi } from "vitest";
import { getPublicAppOrigin, isPrivateOwnerMode, isSignupEnabled, isWorkspaceUserAllowed } from "./mode";

afterEach(() => vi.unstubAllEnvs());

describe("Vanessa commercial/private access boundaries", () => {
  it("defaults to login-required mode and closed registration", () => {
    vi.stubEnv("VANESSA_PRIVATE_OWNER_MODE", undefined);
    vi.stubEnv("VANESSA_ALLOW_SIGNUP", undefined);
    expect(isPrivateOwnerMode()).toBe(false);
    expect(isSignupEnabled()).toBe(false);
    expect(isWorkspaceUserAllowed({ email: "OWNER@VANESSA.LOCAL" })).toBe(false);
    expect(isWorkspaceUserAllowed({ email: "sales@example.com" })).toBe(true);
  });
  it("enables individual signup only by explicit commercial opt-in", () => {
    vi.stubEnv("VANESSA_PRIVATE_OWNER_MODE", "false");
    vi.stubEnv("VANESSA_ALLOW_SIGNUP", "true");
    expect(isSignupEnabled()).toBe(true);
    vi.stubEnv("VANESSA_PRIVATE_OWNER_MODE", "true");
    expect(isSignupEnabled()).toBe(false);
    expect(isWorkspaceUserAllowed({ email: "owner@vanessa.local" })).toBe(true);
  });
  it("requires a trusted HTTPS callback origin, except local development", () => {
    vi.stubEnv("VANESSA_APP_URL", "https://vanessa.example.com/something");
    expect(getPublicAppOrigin()).toBe("https://vanessa.example.com");
    vi.stubEnv("VANESSA_APP_URL", "http://vanessa.example.com");
    expect(getPublicAppOrigin()).toBeNull();
    vi.stubEnv("VANESSA_APP_URL", "http://localhost:3000");
    expect(getPublicAppOrigin()).toBe("http://localhost:3000");
  });
});
