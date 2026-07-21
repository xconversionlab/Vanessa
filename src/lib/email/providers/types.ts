/**
 * Email Provider Abstraction (Module 8, DL-015). Every provider
 * (Resend, and later SES/Postmark/SendGrid) implements this interface.
 * Calling code (the queue processor) depends only on `EmailProvider` —
 * adding a new provider means writing one new file that implements this
 * interface and registering it in `providers/index.ts`, never touching
 * the queue processor or any Server Action.
 */

export interface SendEmailParams {
  from: string;
  to: string;
  cc?: string[];
  bcc?: string[];
  subject: string;
  html: string;
  text?: string;
  /** Provider-side idempotency, when the provider supports it (Resend
   * does, via a header) — belt-and-suspenders alongside our own
   * email_queue.idempotency_key uniqueness constraint. */
  idempotencyKey?: string;
}

export interface SendEmailResult {
  success: true;
  providerMessageId: string;
}

export interface SendEmailError {
  success: false;
  /** Whether retrying this send might succeed (transient provider
   * error) vs. definitely won't (invalid recipient, etc.) — drives
   * the queue's retry-vs-dead-letter decision. */
  retryable: boolean;
  message: string;
}

export interface EmailProvider {
  readonly name: "resend" | "ses" | "postmark" | "sendgrid";
  send(params: SendEmailParams): Promise<SendEmailResult | SendEmailError>;
}
