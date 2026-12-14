import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getPublicAppOrigin, isPrivateOwnerMode, isWorkspaceUserAllowed } from "@/lib/auth/mode";

export async function GET(request: NextRequest) {
  const origin = getPublicAppOrigin() ?? request.nextUrl.origin;
  const code = request.nextUrl.searchParams.get("code");
  if (!isPrivateOwnerMode() && code) {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error && data.user && isWorkspaceUserAllowed(data.user)) {
        const target = request.nextUrl.searchParams.get("flow") === "recovery" ? "/reset-password" : "/dashboard";
        return NextResponse.redirect(new URL(target, origin));
      }
    } catch { /* expired or invalid session */ }
  }
  return NextResponse.redirect(new URL("/login?status=expired", origin));
}
