import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processEmailQueue } from "@/lib/email/queue";

function isValidCronAuthorization(authHeader: string | null, cronSecret: string): boolean {
  if (!authHeader) return false;
  const expected = `Bearer ${cronSecret}`;
  const a = createHash("sha256").update(authHeader).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Vercel Cron endpoint (Module 8) — processes every user's pending
 * email queue on a schedule (see vercel.json).
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    console.error("CRON_SECRET is not configured");
    return NextResponse.json({ error: "Cron not configured" }, { status: 500 });
  }
  if (!isValidCronAuthorization(authHeader, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();

  const { data: usersWithPending, error } = await supabase
    .from("email_queue")
    .select("user_id")
    .eq("status", "pending")
    .lte("next_attempt_at", new Date().toISOString());

  if (error) {
    console.error("Cron queue query failed", { code: error.code });
    return NextResponse.json({ error: "Couldn't query the queue" }, { status: 500 });
  }

  const uniqueUserIds = Array.from(new Set((usersWithPending ?? []).map((r) => r.user_id)));
  const results: Record<string, unknown> = {};

  for (const userId of uniqueUserIds) {
    try {
      results[userId] = await processEmailQueue(supabase, userId);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("Cron queue processing failed for user", { message });
      results[userId] = { error: message };
    }
  }

  return NextResponse.json({ processedUsers: uniqueUserIds.length, results });
}
