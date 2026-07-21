import "server-only";
import { resendProvider } from "./resend";
import type { EmailProvider } from "./types";

/**
 * Provider registry (Module 8). Adding SES/Postmark/SendGrid later:
 * write `ses.ts` implementing `EmailProvider`, add one line here.
 * Nothing else in the codebase changes.
 */
const providers: Record<string, EmailProvider> = {
  resend: resendProvider,
};

export function getEmailProvider(name: string = "resend"): EmailProvider {
  const provider = providers[name];
  if (!provider) {
    throw new Error(`Unknown email provider "${name}". Registered: ${Object.keys(providers).join(", ")}`);
  }
  return provider;
}

export type { EmailProvider, SendEmailParams, SendEmailResult, SendEmailError } from "./types";
