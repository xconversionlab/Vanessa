import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { mintOwnerSession } from "@/lib/auth/owner";
import { isPrivateOwnerMode, isWorkspaceUserAllowed } from "@/lib/auth/mode";

const LEGACY_AUTH_PATHS = ["/unlock", "/login", "/signup", "/callback", "/forgot-password", "/reset-password"];
const PUBLIC_PATHS = new Set(["/", "/pricing", "/login", "/signup", "/forgot-password", "/reset-password", "/auth/callback"]);
const PASSTHROUGH_API_PREFIXES = ["/api/health", "/api/cron/", "/api/webhooks/"];

function isLegacyAuthPath(path: string): boolean {
  return LEGACY_AUTH_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
}

function isPassthroughApiPath(path: string): boolean {
  return PASSTHROUGH_API_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix));
}

function withIframeCookieSupport(request: NextRequest, options: CookieOptions): CookieOptions {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const isHttps =
    forwardedProto?.split(",")[0]?.trim() === "https" ||
    request.url.startsWith("https://") ||
    process.env.NODE_ENV === "production";
  const isIframe = request.headers.get("sec-fetch-dest") === "iframe";

  if (isHttps && isIframe) {
    return { ...options, secure: true, sameSite: "none" };
  }
  return options;
}

/**
 * Refreshes verified Supabase sessions. Public mode never auto-mints an
 * owner session; the original direct dashboard is explicitly private-only.
 */
export async function updateSession(request: NextRequest) {
  const path = request.nextUrl.pathname;

  const privateMode = isPrivateOwnerMode();
  if (privateMode && (path === "/" || isLegacyAuthPath(path))) {
    const target = request.nextUrl.clone();
    target.pathname = "/dashboard";
    target.search = "";
    return NextResponse.redirect(target);
  }

  if ((!privateMode && PUBLIC_PATHS.has(path)) || isPassthroughApiPath(path)) {
    return NextResponse.next({ request });
  }

  const pendingCookies = new Map<string, { value: string; options: CookieOptions }>();
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anonKey) {
    if (privateMode) return response;
    const target = request.nextUrl.clone();
    target.pathname = "/login";
    target.search = "?status=unavailable";
    return NextResponse.redirect(target);
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        for (const { name, value, options } of cookiesToSet) {
          request.cookies.set(name, value);
          pendingCookies.set(name, { value, options });
        }
        response = NextResponse.next({ request });
        for (const [name, { value, options }] of pendingCookies) {
          response.cookies.set(name, value, withIframeCookieSupport(request, options));
        }
      },
    },
  });

  let user: { id: string; email?: string } | null = null;
  try {
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();
    if (authUser && isWorkspaceUserAllowed(authUser)) {
      user = authUser;
    }
  } catch {
    user = null;
  }

  if (!user && !privateMode) {
    // POST/server actions still enforce requireAuthenticatedUser themselves.
    // Do not replay a protected POST to the login route.
    if (request.method !== "GET" && request.method !== "HEAD") return response;
    const target = request.nextUrl.clone();
    target.pathname = "/login";
    target.search = "";
    const redirect = NextResponse.redirect(target);
    for (const [name, { value, options }] of pendingCookies) {
      redirect.cookies.set(name, value, withIframeCookieSupport(request, options));
    }
    return redirect;
  }

  if (!user && privateMode && serviceRoleKey) {
    try {
      const admin = createAdminClient();
      await mintOwnerSession(admin, supabase);
    } catch (err) {
      console.error("Failed to initialize single-owner workspace session", {
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return response;
}
