/**
 * Client-safe plain-text preview helper (Module 8). NOT used for
 * security — the real sanitization is `sanitize.ts`'s
 * `sanitizeEmailHtml`/`htmlToPlainText`, which are `server-only` and
 * run before any storage or send. This is a rendering convenience for
 * the composer's "plain text preview" toggle only: a quick client-side
 * tag-strip so the user sees roughly what a plain-text mail client
 * would show, nothing more.
 */
export function htmlToPlainTextPreview(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
