import "server-only";

/**
 * Deterministic hint extraction from raw ingested text (Master Spec
 * Section 18.1's signals 1-4, gathered before any matching runs). Pure
 * function, no I/O — testable without a database or AI call. Regex-
 * based, not AI-based: phone numbers, DOT numbers, and email addresses
 * follow predictable enough patterns that reaching for an LLM call to
 * find them would be slower and less reliable than a pattern match.
 *
 * Company/contact NAME extraction from free-form text is NOT attempted
 * here — that genuinely needs language understanding (Section 18.1
 * signal 5, AI fuzzy matching) and is out of this function's scope by
 * design; this function only extracts what's reliably pattern-matchable.
 */

export interface ExtractedHints {
  phones: string[];
  dotNumbers: string[];
  emails: string[];
  emailDomains: string[];
}

const PHONE_REGEX = /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g;
const DOT_REGEX = /\bDOT\s*#?\s*(\d{6,8})\b/gi;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

export function extractHints(text: string): ExtractedHints {
  const phones = Array.from(new Set((text.match(PHONE_REGEX) ?? []).map((p) => p.trim())));

  const dotNumbers = Array.from(
    new Set(
      Array.from(text.matchAll(DOT_REGEX)).map((m) => m[1]).filter((v): v is string => !!v)
    )
  );

  const emails = Array.from(new Set((text.match(EMAIL_REGEX) ?? []).map((e) => e.toLowerCase())));
  const emailDomains = Array.from(
    new Set(emails.map((e) => e.split("@")[1]).filter((v): v is string => !!v))
  );

  return { phones, dotNumbers, emails, emailDomains };
}
