import "server-only";
import { NextResponse } from "next/server";

export async function GET() {
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  const supabaseAdminConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  );
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY);
  const resendConfigured = Boolean(process.env.RESEND_API_KEY);

  const ready = supabaseConfigured && supabaseAdminConfigured;

  return NextResponse.json({
    status: ready ? "ok" : "configuration_required",
    timestamp: new Date().toISOString(),
    checks: {
      supabaseConfigured,
      supabaseAdminConfigured,
      geminiConfigured,
      resendConfigured,
    },
  });
}
