import type { Metadata } from "next";
import { getPendingImports } from "@/actions/import";
import { ImportWizard } from "@/components/import/import-wizard";
import { ImportHistory } from "@/components/import/import-history";

export const metadata: Metadata = { title: "Import companies — Vanessa" };

export default async function ImportPage() {
  const historyResult = await getPendingImports();
  const history = historyResult.success ? historyResult.data : [];

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <h1 className="mb-6 text-xl font-bold text-text-primary">
        Import companies
      </h1>

      <div className="mb-10 rounded-[8px] border border-border bg-surface p-6">
        <ImportWizard />
      </div>

      {history.length > 0 && (
        <div>
          <h2 className="mb-3 text-sm font-semibold text-text-primary">
            Import history
          </h2>
          <ImportHistory imports={history} />
        </div>
      )}
    </div>
  );
}
