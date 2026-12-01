import "server-only";
import { Webhook } from "svix";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";

type EmailUpdate = Database["public"]["Tables"]["emails"]["Update"];

/**
 * Resend webhook handler (Module 8). This is the ONE unauthenticated
 * route in the app — webhook requests come from Resend's servers, not
 * a logged-in user, so it cannot go through the normal
 * `supabase.auth.getUser()` session check every Server Action uses.
 * Security instead comes from Svix signature verification (Resend's
 * webhooks are Svix-signed): a request without a valid signature is
 * rejected before any database read or write, full stop.
 *
 * Uses the admin client (service role, bypasses RLS) deliberately and
 * narrowly — this is the one legitimate case for it: the webhook payload
 * identifies the email by ID, and there's no "current user session" to
 * scope an RLS-respecting query by. The email_id → user_id lookup below
 * is what re-establishes tenant scoping for every subsequent write.
 */
export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) {
    console.error("RESEND_WEBHOOK_SECRET is not configured");
    return NextResponse.json({ error: "Webhook not configured" }, { status: 500 });
  }

  const payload = await request.text();
  const svixId = request.headers.get("svix-id");
  const svixTimestamp = request.headers.get("svix-timestamp");
  const svixSignature = request.headers.get("svix-signature");

  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json({ error: "Missing webhook signature headers" }, { status: 400 });
  }

  let event: unknown;
  try {
    const wh = new Webhook(secret);
    event = wh.verify(payload, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    });
  } catch {
    // Invalid signature — reject before touching the database.
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  const parsed = parseResendEvent(event);
  if (!parsed) {
    // Unrecognized event shape — acknowledge with 200 so Resend doesn't
    // retry indefinitely, but don't process it.
    return NextResponse.json({ received: true, processed: false });
  }

  const supabase = createAdminClient();

  const { data: email } = await supabase
    .from("emails")
    .select("id, user_id")
    .eq("provider_message_id", parsed.providerMessageId)
    .maybeSingle();

  if (!email) {
    // No matching email — either a test webhook or a message this
    // system didn't send. Acknowledge, don't error (Resend would retry
    // otherwise, and retrying won't make the email exist).
    return NextResponse.json({ received: true, processed: false, reason: "no matching email" });
  }

  const { error: eventError } = await supabase.from("email_events").insert({
    user_id: email.user_id,
    email_id: email.id,
    event_type: parsed.eventType,
    provider: "resend",
    raw_payload: JSON.parse(JSON.stringify(parsed.rawPayload)),
    occurred_at: parsed.occurredAt,
  });

  if (eventError) {
    console.error("Failed to record email webhook event", { code: eventError.code });
    return NextResponse.json({ error: "Database write failed" }, { status: 500 });
  }

  const statusUpdate = mapEventToEmailUpdate(parsed.eventType, parsed.occurredAt);
  if (statusUpdate) {
    const { error: updateError } = await supabase
      .from("emails")
      .update(statusUpdate)
      .eq("id", email.id);
    if (updateError) {
      console.error("Failed to update email status from webhook", { code: updateError.code });
      return NextResponse.json({ error: "Database update failed" }, { status: 500 });
    }
  }

  return NextResponse.json({ received: true, processed: true });
}

interface ParsedResendEvent {
  eventType: "delivered" | "opened" | "clicked" | "bounced" | "complained" | "deferred" | "sent";
  providerMessageId: string;
  occurredAt: string;
  rawPayload: Record<string, unknown>;
}

const RESEND_EVENT_MAP: Record<string, ParsedResendEvent["eventType"]> = {
  "email.delivered": "delivered",
  "email.opened": "opened",
  "email.clicked": "clicked",
  "email.bounced": "bounced",
  "email.complained": "complained",
  "email.delivery_delayed": "deferred",
  "email.sent": "sent",
};

function parseResendEvent(event: unknown): ParsedResendEvent | null {
  if (!event || typeof event !== "object") return null;
  const e = event as Record<string, unknown>;
  const type = typeof e.type === "string" ? e.type : null;
  const data = e.data as Record<string, unknown> | undefined;
  const messageId = data && typeof data.email_id === "string" ? data.email_id : null;

  if (!type || !messageId || !(type in RESEND_EVENT_MAP)) return null;

  return {
    eventType: RESEND_EVENT_MAP[type]!,
    providerMessageId: messageId,
    occurredAt: typeof e.created_at === "string" ? e.created_at : new Date().toISOString(),
    rawPayload: e,
  };
}

function mapEventToEmailUpdate(
  eventType: ParsedResendEvent["eventType"],
  occurredAt: string
): EmailUpdate | null {
  switch (eventType) {
    case "delivered":
      return { status: "delivered", delivered_at: occurredAt };
    case "opened":
      return { status: "opened", opened_at: occurredAt };
    case "clicked":
      return { status: "clicked", clicked_at: occurredAt };
    case "bounced":
      return { status: "bounced", bounced_at: occurredAt };
    case "complained":
      return { status: "complained", complained_at: occurredAt };
    case "deferred":
      return { deferred_at: occurredAt };
    default:
      return null;
  }
}
