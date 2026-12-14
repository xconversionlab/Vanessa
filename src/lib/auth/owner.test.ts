import { describe, it, expect, vi, beforeEach } from "vitest";
import { DEFAULT_OWNER_EMAIL, mintOwnerSession, resolveWorkspaceOwner } from "./owner";

function makeAdminMock(overrides?: {
  listUsers?: ReturnType<typeof vi.fn>;
  createUser?: ReturnType<typeof vi.fn>;
  generateLink?: ReturnType<typeof vi.fn>;
}) {
  return {
    auth: {
      admin: {
        listUsers: overrides?.listUsers ?? vi.fn(),
        createUser: overrides?.createUser ?? vi.fn(),
        generateLink: overrides?.generateLink ?? vi.fn(),
      },
    },
  } as unknown as Parameters<typeof resolveWorkspaceOwner>[0];
}

describe("single-user workspace owner resolution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the designated legacy owner without accidentally selecting a commercial account", async () => {
    const listUsers = vi.fn().mockResolvedValue({
      data: {
        users: [
          {
            id: "user-newer",
            email: "second@example.com",
            created_at: "2026-06-02T00:00:00Z",
            user_metadata: { full_name: "Second" },
          },
          {
            id: "user-primary",
            email: DEFAULT_OWNER_EMAIL,
            created_at: "2026-06-01T00:00:00Z",
            user_metadata: { full_name: "Friend" },
          },
        ],
      },
      error: null,
    });
    const createUser = vi.fn();

    const result = await resolveWorkspaceOwner(makeAdminMock({ listUsers, createUser }));
    expect(result).toEqual({
      owner: {
        id: "user-primary",
        email: DEFAULT_OWNER_EMAIL,
        fullName: "Friend",
      },
    });
    expect(createUser).not.toHaveBeenCalled();
  });

  it("auto-provisions the single workspace owner when auth.users is empty", async () => {
    const listUsers = vi.fn().mockResolvedValue({ data: { users: [] }, error: null });
    const createUser = vi.fn().mockResolvedValue({
      data: {
        user: {
          id: "auto-owner-1",
          email: DEFAULT_OWNER_EMAIL,
          user_metadata: { full_name: "Annie" },
        },
      },
      error: null,
    });

    const result = await resolveWorkspaceOwner(makeAdminMock({ listUsers, createUser }));
    expect(createUser).toHaveBeenCalledWith({
      email: DEFAULT_OWNER_EMAIL,
      email_confirm: true,
      user_metadata: { full_name: "Annie" },
    });
    expect(result).toEqual({
      owner: {
        id: "auto-owner-1",
        email: DEFAULT_OWNER_EMAIL,
        fullName: "Annie",
      },
    });
  });

  it("recovers cleanly if concurrent first requests race on owner creation", async () => {
    const listUsers = vi
      .fn()
      .mockResolvedValueOnce({ data: { users: [] }, error: null })
      .mockResolvedValueOnce({
        data: {
          users: [
            {
              id: "raced-owner-1",
              email: DEFAULT_OWNER_EMAIL,
              created_at: "2026-06-01T00:00:00Z",
              user_metadata: { full_name: "Annie" },
            },
          ],
        },
        error: null,
      });
    const createUser = vi.fn().mockResolvedValue({
      data: { user: null },
      error: { message: "User already registered" },
    });

    const result = await resolveWorkspaceOwner(makeAdminMock({ listUsers, createUser }));
    expect(result).toEqual({
      owner: {
        id: "raced-owner-1",
        email: DEFAULT_OWNER_EMAIL,
        fullName: "Annie",
      },
    });
  });

  it("mints and verifies a single-owner RLS session cleanly", async () => {
    const listUsers = vi.fn().mockResolvedValue({
      data: {
        users: [
          {
            id: "owner-1",
            email: DEFAULT_OWNER_EMAIL,
            created_at: "2026-06-01T00:00:00Z",
            user_metadata: {},
          },
        ],
      },
      error: null,
    });
    const generateLink = vi.fn().mockResolvedValue({
      data: { properties: { hashed_token: "hashed-magic-token" } },
      error: null,
    });
    const verifyOtp = vi.fn().mockResolvedValue({
      data: { user: { id: "owner-1" } },
      error: null,
    });

    const result = await mintOwnerSession(
      makeAdminMock({ listUsers, generateLink }),
      { auth: { verifyOtp } }
    );

    expect(result).toEqual({
      ok: true,
      owner: { id: "owner-1", email: DEFAULT_OWNER_EMAIL, fullName: null },
    });
    expect(verifyOtp).toHaveBeenCalledWith({
      token_hash: "hashed-magic-token",
      type: "magiclink",
    });
  });
});
