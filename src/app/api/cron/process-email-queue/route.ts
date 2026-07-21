import "server-only";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processEmailQueue } from "@/lib/email/queue";

/**
 * Vercel Cron endpoint (Module 8) — processes every user's pending
 * email queue on a schedule (see vercel.json). Uses the admin client
 * deliberately: a cron invocation has no request-bound user session,
 * so it iterates every user with pending queue rows and processes each
 * one's queue scoped to that user's own rows — RLS is bypassed at the
 * connection level (admin client) but re-enforced in application logic
 * by processing one user_id at a time, never a cross-user batch query.
 *
 * Security: verified via CRON_SECRET (Vercel Cron sends this as a
 * bearer token automatically when configured) — a request without it
 * is rejected before any database access, same discipline as the
 * webhook handler's signature check.
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    console.error("CRON_SECRET is not configured");
    return NextResponse.json({ error: "Cron not configured" }, { status: 500 });
  }
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();

  const { data: usersWithPending, error } = await supabase
    .from("email_queue")
    .select("user_id")
    .eq("status", "pending")
    .lte("next_attempt_at", new Date().toISOString());

  if (error) {
    return NextResponse.json({ error: "Couldn't query the queue" }, { status: 500 });
  }

  const uniqueUserIds = Array.from(new Set((usersWithPending ?? []).map((r) => r.user_id)));
  const results: Record<string, unknown> = {};

  for (const userId of uniqueUserIds) {
    try {
      results[userId] = await processEmailQueue(supabase, userId);
    } catch (err) {
      results[userId] = { error: err instanceof Error ? err.message : String(err) };
    }
  }

  return NextResponse.json({ processedUsers: uniqueUserIds.length, results });
}
