import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const mockGetUser = vi.fn();
const mockVerifyOtp = vi.fn();
const mockMintOwnerSession = vi.fn();
const mockCreateAdminClient = vi.fn(() => ({ admin: true }));

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: mockGetUser,
      verifyOtp: mockVerifyOtp,
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mockCreateAdminClient,
}));

vi.mock("@/lib/auth/owner", () => ({
  mintOwnerSession: mockMintOwnerSession,
}));

describe("middleware updateSession — direct-to-dashboard single-user flow", () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
    process.env.VANESSA_PRIVATE_OWNER_MODE = "true";
  });

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it("redirects / and legacy auth paths directly to /dashboard", async () => {
    const { updateSession } = await import("./middleware");

    for (const path of ["/", "/unlock", "/login", "/signup", "/callback"]) {
      const res = await updateSession(new NextRequest(`http://localhost:3000${path}`));
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("http://localhost:3000/dashboard");
    }
    expect(mockMintOwnerSession).not.toHaveBeenCalled();
  });

  it("commercial mode serves public pages and never mints the legacy owner", async () => {
    delete process.env.VANESSA_PRIVATE_OWNER_MODE;
    const { updateSession } = await import("./middleware");
    for (const path of ["/", "/pricing", "/login", "/signup", "/forgot-password", "/reset-password", "/auth/callback"]) {
      const response = await updateSession(new NextRequest(`http://localhost:3000${path}`));
      expect(response.status).toBe(200);
    }
    mockGetUser.mockResolvedValue({ data: { user: null } });
    const response = await updateSession(new NextRequest("http://localhost:3000/dashboard"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/login");
    expect(mockMintOwnerSession).not.toHaveBeenCalled();
  });

  it("commercial mode rejects legacy owner cookies but accepts individual user sessions", async () => {
    delete process.env.VANESSA_PRIVATE_OWNER_MODE;
    const { updateSession } = await import("./middleware");
    mockGetUser.mockResolvedValue({ data: { user: { id: "owner", email: "owner@vanessa.local" } } });
    expect((await updateSession(new NextRequest("http://localhost:3000/dashboard"))).status).toBe(307);
    mockGetUser.mockResolvedValue({ data: { user: { id: "person", email: "person@example.com" } } });
    expect((await updateSession(new NextRequest("http://localhost:3000/dashboard"))).status).toBe(200);
    expect(mockMintOwnerSession).not.toHaveBeenCalled();
  });

  it("passes through health, cron, and webhook routes without minting browser sessions", async () => {
    const { updateSession } = await import("./middleware");

    for (const path of [
      "/api/health",
      "/api/cron/process-email-queue",
      "/api/webhooks/resend",
    ]) {
      const res = await updateSession(new NextRequest(`http://localhost:3000${path}`));
      expect(res.status).toBe(200);
    }
    expect(mockGetUser).not.toHaveBeenCalled();
    expect(mockMintOwnerSession).not.toHaveBeenCalled();
  });

  it("allows requests with an existing owner session through to /dashboard without re-minting", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "owner-uuid-1", email: "owner@vanessa.local" } },
      error: null,
    });
    const { updateSession } = await import("./middleware");
    const res = await updateSession(new NextRequest("http://localhost:3000/dashboard"));

    expect(res.status).toBe(200);
    expect(mockMintOwnerSession).not.toHaveBeenCalled();
  });

  it("transparently establishes the single-owner RLS session when no cookie exists yet", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    mockMintOwnerSession.mockResolvedValue({
      ok: true,
      owner: { id: "owner-uuid-1", email: "owner@vanessa.local", fullName: "Owner" },
    });

    const { updateSession } = await import("./middleware");
    const res = await updateSession(new NextRequest("http://localhost:3000/dashboard"));

    expect(res.status).toBe(200);
    expect(mockCreateAdminClient).toHaveBeenCalledTimes(1);
    expect(mockMintOwnerSession).toHaveBeenCalledTimes(1);
  });
});
