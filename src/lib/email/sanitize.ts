import "server-only";
import sanitizeHtml from "sanitize-html";

/**
 * HTML sanitization (Module 8, DL-015 security review). Applied to
 * EVERY email body — AI-generated or user-composed — before storage
 * AND again before send, so there's one code path, not two policies
 * that could drift apart.
 */
export function sanitizeEmailHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "p", "br", "b", "strong", "i", "em", "u", "a", "ul", "ol", "li",
      "h1", "h2", "h3", "h4", "blockquote", "hr", "table", "thead",
      "tbody", "tr", "td", "th", "img", "span", "div",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "width", "height"],
      "*": ["style"],
    },
    allowedStyles: {
      "*": {
        color: [/^#[0-9a-f]{3,6}$/i, /^rgb\(/],
        "text-align": [/^left$|^right$|^center$/],
        "font-weight": [/^bold$|^normal$|^\d+$/],
      },
    },
    // No scripts, no forms, no iframes, no event handlers — sanitize-html
    // strips these by default when not in allowedTags; explicit here for
    // clarity, not because the default is untrusted.
    disallowedTagsMode: "discard",
    allowedSchemes: ["http", "https", "mailto"],
  });
}

/** Plain-text fallback derived from the sanitized HTML (Master Spec's
 * "plain text preview" requirement) — strips all tags, collapses
 * whitespace. Not a full HTML-to-text converter (no link text
 * extraction, no list formatting) — sufficient for a readable fallback,
 * not a rendering engine. */
export function htmlToPlainText(html: string): string {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
