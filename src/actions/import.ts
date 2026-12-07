"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { parseCsv, MAX_IMPORT_FILE_SIZE_BYTES } from "@/lib/csv/parse";
import {
  columnMappingSchema,
  importRowSchema,
  applyMapping,
  importIdSchema,
} from "@/lib/validators/lead-import";
import { ok, fail, type ActionResult } from "@/lib/utils/errors";
import type {
  ParseImportResult,
  ExecuteImportResult,
  ImportRowError,
  LeadImport,
} from "@/types/lead-import";

/**
 * Lead Import Server Actions (Module 5). Design decisions are recorded
 * in full in docs/decision-log.md DL-010 — this file implements that
 * review's conclusions: parsed rows persisted in Postgres (not Supabase
 * Storage), per-row inserts (not batch, to preserve partial success),
 * one upfront duplicate-detection query (not per-row), every row
 * accounted for in imported/skipped/error counts.
 */

export async function parseImportFile(formData: FormData): Promise<ActionResult<ParseImportResult>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return fail("No file was uploaded", "VALIDATION_ERROR");
  }
  if (file.size === 0) {
    return fail("The file is empty", "VALIDATION_ERROR");
  }
  if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
    return fail(
      `File is too large. The limit is ${MAX_IMPORT_FILE_SIZE_BYTES / (1024 * 1024)} MB.`,
      "VALIDATION_ERROR"
    );
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const fileHash = createHash("sha256").update(bytes).digest("hex");
  const text = new TextDecoder("utf-8").decode(bytes);

  const parsed = parseCsv(text);
  if (!parsed.ok) {
    switch (parsed.error.code) {
      case "FILE_TOO_LARGE":
        return fail("File is too large.", "VALIDATION_ERROR");
      case "TOO_MANY_ROWS":
        return fail(
          `This file has ${parsed.error.actualRows} rows. Imports are capped at ${parsed.error.maxRows} rows — split the file and import in batches.`,
          "VALIDATION_ERROR"
        );
      case "EMPTY_FILE":
        return fail("The file has no data in it.", "VALIDATION_ERROR");
      case "NO_HEADERS":
        return fail("Couldn't find a header row. Make sure the first row has column names.", "VALIDATION_ERROR");
      case "PARSE_ERROR":
        return fail(`Couldn't read this file as CSV: ${parsed.error.message}`, "VALIDATION_ERROR");
    }
  }

  const { headers, rows } = parsed.data;

  // Idempotency check (DL-010): warn if this exact file content was
  // already imported, before the user invests time in mapping columns.
  const { data: priorImport } = await supabase
    .from("lead_imports")
    .select("completed_at, imported_count")
    .eq("user_id", user.id)
    .eq("file_hash", fileHash)
    .eq("status", "completed")
    .order("completed_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: importRow, error: insertError } = await supabase
    .from("lead_imports")
    .insert({
      user_id: user.id,
      file_name: file.name,
      total_rows: rows.length,
      parsed_rows: rows,
      file_hash: fileHash,
      status: "pending",
    })
    .select("id")
    .single();

  if (insertError || !importRow) {
    return fail("Couldn't start the import. Try again.", "DATABASE_ERROR");
  }

  return ok({
    importId: importRow.id,
    headers,
    preview: rows.slice(0, 10),
    totalRows: rows.length,
    duplicateFileWarning: priorImport?.completed_at
      ? { importedAt: priorImport.completed_at, importedCount: priorImport.imported_count }
      : null,
  });
}

export async function getPendingImports(): Promise<ActionResult<LeadImport[]>> {
  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from("lead_imports")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return fail("Couldn't load import history. Try again.", "DATABASE_ERROR");
  }

  return ok(data ?? []);
}

export async function executeImport(
  importId: string,
  mappingInput: unknown
): Promise<ActionResult<ExecuteImportResult>> {
  const parsedId = importIdSchema.safeParse(importId);
  if (!parsedId.success) {
    return fail("Invalid import id", "VALIDATION_ERROR");
  }

  const parsedMapping = columnMappingSchema.safeParse(mappingInput);
  if (!parsedMapping.success) {
    return fail(parsedMapping.error.issues[0]?.message ?? "Invalid column mapping", "VALIDATION_ERROR");
  }
  const mapping = parsedMapping.data;

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase, user } = auth;

  const { data: importRow, error: fetchError } = await supabase
    .from("lead_imports")
    .select("*")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (fetchError) {
    return fail("Couldn't load the import. Try again.", "DATABASE_ERROR");
  }
  if (!importRow) {
    return fail("Import not found", "NOT_FOUND");
  }
  if (!Array.isArray(importRow.parsed_rows)) {
    return fail("This import has no data to process. Start a new import.", "VALIDATION_ERROR");
  }

  const rawRows = importRow.parsed_rows as Record<string, string>[];

  // Mark as processing before doing any work, so a resumed/duplicate
  // executeImport call for the same importId is visible in the audit
  // trail even if this run is interrupted (DL-010's recovery story).
  await supabase.from("lead_imports").update({ status: "processing" }).eq("id", parsedId.data);

  // One upfront query builds the duplicate-detection snapshot — not one
  // query per row (DL-010's performance reasoning). Keys are normalized
  // so "1234567" and " 1234567 " match, and name+state matching is
  // case-insensitive.
  const { data: existingCompanies } = await supabase
    .from("companies")
    .select("dot_number, name, state")
    .eq("user_id", user.id);

  const dotSeen = new Set<string>();
  const nameStateSeen = new Set<string>();
  for (const c of existingCompanies ?? []) {
    if (c.dot_number) dotSeen.add(c.dot_number.trim());
    if (c.name && c.state) nameStateSeen.add(`${c.name.trim().toLowerCase()}|${c.state.trim().toLowerCase()}`);
  }

  const errors: ImportRowError[] = [];
  let imported = 0;
  let skipped = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const rowNumber = i + 2; // +1 for 0-index, +1 for the header row itself
    const rawRow = rawRows[i];
    if (!rawRow) continue;

    const mapped = applyMapping(rawRow, mapping);
    const validated = importRowSchema.safeParse(mapped);

    if (!validated.success) {
      errors.push({
        row: rowNumber,
        type: "validation",
        message: validated.error.issues[0]?.message ?? "Invalid row",
      });
      continue;
    }

    const row = validated.data;
    const dotKey = row.dot_number?.trim();
    const nameStateKey = row.name && row.state ? `${row.name.trim().toLowerCase()}|${row.state.trim().toLowerCase()}` : null;

    const isDuplicate =
      (dotKey && dotSeen.has(dotKey)) || (nameStateKey && nameStateSeen.has(nameStateKey));

    if (isDuplicate) {
      skipped++;
      errors.push({
        row: rowNumber,
        type: "duplicate",
        message: `"${row.name}" already exists in your companies`,
      });
      continue;
    }

    const { error: insertError } = await supabase.from("companies").insert({
      user_id: user.id,
      name: row.name,
      company_type: row.company_type,
      dot_number: row.dot_number,
      mc_number: row.mc_number,
      fleet_size: row.fleet_size,
      phone: row.phone,
      email: row.email,
      website: row.website,
      address_line1: row.address_line1,
      city: row.city,
      state: row.state,
      zip: row.zip,
      owner_name: row.owner_name,
      currently_hiring: row.currently_hiring,
      has_internal_recruiter: row.has_internal_recruiter,
      outsources_recruiting: row.outsources_recruiting,
      notes: row.notes,
      source: "import",
      lead_import_id: parsedId.data,
    });

    if (insertError) {
      errors.push({ row: rowNumber, type: "database", message: "Couldn't save this row." });
      continue;
    }

    imported++;
    if (dotKey) dotSeen.add(dotKey);
    if (nameStateKey) nameStateSeen.add(nameStateKey);
  }

  const errorCount = errors.filter((e) => e.type !== "duplicate").length;

  await supabase
    .from("lead_imports")
    .update({
      status: "completed",
      imported_count: imported,
      skipped_count: skipped,
      error_count: errorCount,
      errors,
      column_mapping: mapping,
      completed_at: new Date().toISOString(),
    })
    .eq("id", parsedId.data);

  revalidatePath("/companies");
  revalidatePath("/companies/import");
  revalidatePath("/dashboard");
  revalidatePath("/leads");
  revalidatePath("/contacts");
  revalidatePath("/relationships");
  revalidatePath("/search");
  revalidatePath("/emails");

  return ok({ imported, skipped, errors });
}

/**
 * Reverts an import's effect: soft-deletes every company it created
 * (DL-006's soft-delete pattern, DL-010's "rollback = revert by
 * lead_import_id" design — not a database ROLLBACK, since there was
 * never one wrapping transaction to roll back).
 */
export async function rollbackImport(importId: string): Promise<ActionResult<{ reverted: number }>> {
  const parsedId = importIdSchema.safeParse(importId);
  if (!parsedId.success) {
    return fail("Invalid import id", "VALIDATION_ERROR");
  }

  const auth = await requireAuthenticatedUser();
  if (!auth) {
    return fail("Workspace session unavailable", "UNAUTHORIZED");
  }
  const { supabase } = auth;

  const { data, error } = await supabase
    .from("companies")
    .update({ is_active: false })
    .eq("lead_import_id", parsedId.data)
    .eq("is_active", true)
    .select("id");

  if (error) {
    return fail("Couldn't roll back the import. Try again.", "DATABASE_ERROR");
  }

  revalidatePath("/companies");
  revalidatePath("/companies/import");
  revalidatePath("/dashboard");
  revalidatePath("/leads");
  revalidatePath("/contacts");
  revalidatePath("/relationships");
  revalidatePath("/search");
  revalidatePath("/emails");

  return ok({ reverted: data?.length ?? 0 });
}
