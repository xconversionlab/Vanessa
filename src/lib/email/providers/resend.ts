import "server-only";
import { Resend } from "resend";
import type { EmailProvider, SendEmailParams, SendEmailResult, SendEmailError } from "./types";

/**
 * Resend implementation of EmailProvider (Module 8). The only file that
 * imports the `resend` package — everything else in the codebase talks
 * to `EmailProvider`, never this SDK directly (same discipline Module 6
 * established for the Claude SDK: one file owns the vendor import).
 */

let clientInstance: Resend | null = null;

function getClient(): Resend {
  if (!clientInstance) {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      throw new Error("RESEND_API_KEY is not set. Add it to your Vercel environment variables.");
    }
    clientInstance = new Resend(apiKey);
  }
  return clientInstance;
}

export const resendProvider: EmailProvider = {
  name: "resend",

  async send(params: SendEmailParams): Promise<SendEmailResult | SendEmailError> {
    try {
      const client = getClient();
      const { data, error } = await client.emails.send(
        {
          from: params.from,
          to: params.to,
          cc: params.cc,
          bcc: params.bcc,
          subject: params.subject,
          html: params.html,
          text: params.text,
        },
        params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : undefined
      );

      if (error) {
        return {
          success: false,
          retryable: isRetryableResendError(error.name),
          message: error.message,
        };
      }

      if (!data?.id) {
        return { success: false, retryable: true, message: "Resend returned no message id" };
      }

      return { success: true, providerMessageId: data.id };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { success: false, retryable: true, message };
    }
  },
};

/** Resend's error names that indicate a transient/infra problem
 * (worth retrying) vs. a permanent rejection (invalid recipient,
 * validation failure — retrying won't help). */
function isRetryableResendError(errorName: string): boolean {
  const nonRetryable = [
    "validation_error",
    "invalid_from_address",
    "invalid_to_address",
    "missing_required_field",
  ];
  return !nonRetryable.includes(errorName);
}
