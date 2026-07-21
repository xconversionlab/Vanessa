import "server-only";

/**
 * Structured output parser (Module 6). Extracts JSON from Claude's
 * response text, handling the common failure modes: markdown code fences
 * wrapping the JSON, preamble text before the JSON block, and trailing
 * commentary after it.
 *
 * This is the ONLY place in the codebase that touches raw AI response
 * text — every agent gets its response through this parser, then
 * validates the parsed object with its own Zod schema. Direct
 * JSON.parse() of AI output is never correct because Claude sometimes
 * wraps JSON in ```json ... ``` even when instructed not to.
 */

/**
 * Attempts to extract and parse a JSON object or array from a raw
 * response string. Returns the parsed value on success, or null with
 * the raw text preserved for debugging on failure.
 */
export function extractJson(raw: string): { parsed: unknown; error: null } | { parsed: null; error: string } {
  // Fast path: the whole string is valid JSON
  const trimmed = raw.trim();
  try {
    return { parsed: JSON.parse(trimmed), error: null };
  } catch {
    // Continue to repair attempts
  }

  // Strip markdown fences: ```json ... ``` or ``` ... ```
  const fenceMatch = trimmed.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  if (fenceMatch?.[1]) {
    try {
      return { parsed: JSON.parse(fenceMatch[1].trim()), error: null };
    } catch {
      // Continue
    }
  }

  // Find the first { or [ and its matching closer
  const startIdx = findJsonStart(trimmed);
  if (startIdx >= 0) {
    const extracted = extractBalanced(trimmed, startIdx);
    if (extracted) {
      try {
        return { parsed: JSON.parse(extracted), error: null };
      } catch {
        // Fall through to failure
      }
    }
  }

  return { parsed: null, error: "Could not extract valid JSON from the AI response" };
}

function findJsonStart(text: string): number {
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "{" || text[i] === "[") return i;
  }
  return -1;
}

function extractBalanced(text: string, start: number): string | null {
  const open = text[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inString = false;
  let escape = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];

    if (escape) {
      escape = false;
      continue;
    }

    if (ch === "\\") {
      escape = true;
      continue;
    }

    if (ch === '"') {
      inString = !inString;
      continue;
    }

    if (inString) continue;

    if (ch === open) depth++;
    if (ch === close) {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }

  return null;
}
