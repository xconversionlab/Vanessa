import "server-only";
import Papa from "papaparse";

/**
 * CSV parsing wrapper (Module 5). Delegates quoting/escaping/encoding
 * edge cases to papaparse (DL-010's Data Integrity Review — a proven
 * library beats a hand-rolled parser for this problem) rather than
 * reimplementing them.
 */

export const MAX_IMPORT_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMPORT_ROWS = 1000; // Master Spec Section 9.5

export interface CsvParseResult {
  headers: string[];
  rows: Record<string, string>[];
}

export type CsvParseError =
  | { code: "FILE_TOO_LARGE"; maxBytes: number }
  | { code: "TOO_MANY_ROWS"; maxRows: number; actualRows: number }
  | { code: "EMPTY_FILE" }
  | { code: "NO_HEADERS" }
  | { code: "PARSE_ERROR"; message: string };

/**
 * Strips a UTF-8 BOM if present (common in Excel-exported CSVs) before
 * parsing. Files in encodings other than UTF-8 are NOT auto-detected or
 * transcoded — a documented Phase 1 limitation (DL-010).
 */
function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

export function parseCsv(
  rawText: string
): { ok: true; data: CsvParseResult } | { ok: false; error: CsvParseError } {
  const text = stripBom(rawText).trim();
  if (text.length === 0) {
    return { ok: false, error: { code: "EMPTY_FILE" } };
  }

  const result = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
  });

  if (result.errors.length > 0) {
    // papaparse reports per-row errors but can still produce usable data
    // for the rows that parsed fine; only treat this as fatal if nothing
    // parsed at all (matches "never silently discard rows" — a totally
    // malformed file should fail clearly, not partially and silently).
    if (result.data.length === 0) {
      return {
        ok: false,
        error: { code: "PARSE_ERROR", message: result.errors[0]?.message ?? "Could not parse file" },
      };
    }
  }

  const headers = result.meta.fields ?? [];
  if (headers.length === 0) {
    return { ok: false, error: { code: "NO_HEADERS" } };
  }

  if (result.data.length > MAX_IMPORT_ROWS) {
    return {
      ok: false,
      error: { code: "TOO_MANY_ROWS", maxRows: MAX_IMPORT_ROWS, actualRows: result.data.length },
    };
  }

  return { ok: true, data: { headers, rows: result.data } };
}
