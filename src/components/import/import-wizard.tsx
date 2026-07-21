"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { UploadCloud, ArrowRight, CheckCircle2, AlertTriangle } from "lucide-react";
import { parseImportFile, executeImport } from "@/actions/import";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { IMPORTABLE_FIELDS } from "@/types/lead-import";
import type { ParseImportResult, ExecuteImportResult, ImportColumnMapping } from "@/types/lead-import";

type Step = "upload" | "map" | "results";

/**
 * The whole import flow in one client component: upload → map columns →
 * results. Each step is a distinct render branch rather than separate
 * routes, since wizard state (parsed headers/preview, chosen mapping)
 * only needs to live for the duration of one sitting — Module 5's
 * "resume a pending import" affordance (see the import history list on
 * the page itself) is what handles the case where a user leaves and
 * comes back, not this component's own state.
 */
export function ImportWizard() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("upload");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [parseResult, setParseResult] = useState<ParseImportResult | null>(null);
  const [mapping, setMapping] = useState<Partial<ImportColumnMapping>>({});
  const [executeResult, setExecuteResult] = useState<ExecuteImportResult | null>(null);

  function handleUpload(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await parseImportFile(formData);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setParseResult(result.data);

      // Best-effort auto-mapping: match CSV headers to fields by loose
      // name similarity, so the user usually only needs to confirm, not
      // build the mapping from scratch.
      const autoMapping: Partial<ImportColumnMapping> = {};
      for (const field of IMPORTABLE_FIELDS) {
        const match = result.data.headers.find((h) =>
          h.toLowerCase().replace(/[\s_-]+/g, "") === field.key.toLowerCase().replace(/[\s_-]+/g, "")
        );
        if (match) autoMapping[field.key] = match;
      }
      setMapping(autoMapping);
      setStep("map");
    });
  }

  function handleExecute() {
    if (!parseResult) return;
    setError(null);
    startTransition(async () => {
      const result = await executeImport(parseResult.importId, mapping);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setExecuteResult(result.data);
      setStep("results");
      router.refresh();
    });
  }

  if (step === "upload") {
    return (
      <form action={handleUpload} className="flex flex-col gap-4">
        <label
          htmlFor="file"
          className="flex cursor-pointer flex-col items-center gap-3 rounded-[8px] border-2 border-dashed border-border bg-surface p-10 text-center transition-colors hover:border-accent-primary/50"
        >
          <UploadCloud className="h-8 w-8 text-text-secondary" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium text-text-primary">
              Click to choose a CSV file
            </p>
            <p className="mt-1 text-xs text-text-secondary">
              Up to 5 MB, up to 1,000 rows. UTF-8 encoded.
            </p>
          </div>
          <input id="file" name="file" type="file" accept=".csv,text/csv" required className="sr-only" />
        </label>

        <FormError message={error} />

        <Button type="submit" isLoading={isPending} className="self-start">
          Continue
        </Button>
      </form>
    );
  }

  if (step === "map" && parseResult) {
    return (
      <div className="flex flex-col gap-6">
        {parseResult.duplicateFileWarning && (
          <div className="flex items-start gap-3 rounded-[8px] border border-warning/30 bg-warning/5 p-4 text-sm text-warning">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              You already imported an identical file on{" "}
              {new Date(parseResult.duplicateFileWarning.importedAt).toLocaleDateString()}{" "}
              ({parseResult.duplicateFileWarning.importedCount} companies). Continuing is
              safe — matching rows will be skipped, not duplicated.
            </p>
          </div>
        )}

        <div>
          <h2 className="mb-1 text-sm font-semibold text-text-primary">
            Map your columns
          </h2>
          <p className="mb-4 text-sm text-text-secondary">
            {parseResult.totalRows} rows found. Match each field to a column
            from your file, or leave it unmapped to skip it.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            {IMPORTABLE_FIELDS.map((field) => (
              <div key={field.key} className="flex flex-col gap-1.5">
                <label className="text-sm text-text-primary" htmlFor={`map-${field.key}`}>
                  {field.label}
                  {field.required && <span className="text-danger"> *</span>}
                </label>
                <select
                  id={`map-${field.key}`}
                  value={mapping[field.key] ?? ""}
                  onChange={(e) =>
                    setMapping((prev) => ({ ...prev, [field.key]: e.target.value || null }))
                  }
                  className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
                >
                  <option value="">Don&apos;t import</option>
                  {parseResult.headers.map((header) => (
                    <option key={header} value={header}>
                      {header}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>

        {parseResult.preview.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-text-primary">Preview</h3>
            <div className="overflow-x-auto rounded-[8px] border border-border">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface-elevated text-text-secondary">
                  <tr>
                    {parseResult.headers.map((h) => (
                      <th key={h} className="whitespace-nowrap px-3 py-2 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {parseResult.preview.slice(0, 5).map((row, i) => (
                    <tr key={i} className="border-t border-border">
                      {parseResult.headers.map((h) => (
                        <td key={h} className="whitespace-nowrap px-3 py-2 text-text-primary">
                          {row[h] ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <FormError message={error} />

        <div className="flex gap-3">
          <Button
            onClick={handleExecute}
            isLoading={isPending}
            disabled={!mapping.name}
          >
            Import {parseResult.totalRows} rows
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button variant="secondary" onClick={() => setStep("upload")} disabled={isPending}>
            Start over
          </Button>
        </div>
      </div>
    );
  }

  if (step === "results" && executeResult) {
    const hasIssues = executeResult.errors.length > 0;
    return (
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-3 rounded-[8px] border border-success/30 bg-success/5 p-4">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium text-text-primary">
              Imported {executeResult.imported} companies
            </p>
            <p className="text-sm text-text-secondary">
              {executeResult.skipped} skipped as duplicates ·{" "}
              {executeResult.errors.filter((e) => e.type !== "duplicate").length} failed
            </p>
          </div>
        </div>

        {hasIssues && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-text-primary">Row details</h3>
            <div className="max-h-80 overflow-y-auto rounded-[8px] border border-border">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-surface-elevated text-text-secondary">
                  <tr>
                    <th className="px-3 py-2 font-medium">Row</th>
                    <th className="px-3 py-2 font-medium">Type</th>
                    <th className="px-3 py-2 font-medium">Message</th>
                  </tr>
                </thead>
                <tbody>
                  {executeResult.errors.map((e, i) => (
                    <tr key={i} className="border-t border-border">
                      <td className="px-3 py-2 text-text-primary">{e.row}</td>
                      <td className="px-3 py-2 text-text-secondary">{e.type}</td>
                      <td className="px-3 py-2 text-text-primary">{e.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex gap-3">
          <Button onClick={() => router.push("/companies")}>View companies</Button>
          <Button
            variant="secondary"
            onClick={() => {
              setStep("upload");
              setParseResult(null);
              setExecuteResult(null);
              setMapping({});
            }}
          >
            Import another file
          </Button>
        </div>
      </div>
    );
  }

  return null;
}
