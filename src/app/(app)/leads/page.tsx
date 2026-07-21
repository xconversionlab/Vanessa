import type { Metadata } from "next";
import { getLeadIntelligenceDashboard } from "@/actions/lead-intelligence";
import { LeadList } from "@/components/lead-intelligence/lead-list";

export const metadata: Metadata = { title: "Leads — Vanessa" };

export default async function LeadsPage() {
  const result = await getLeadIntelligenceDashboard();

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-6">
      <h1 className="mb-1 text-xl font-bold text-text-primary">Leads</h1>
      <p className="mb-6 text-sm text-text-secondary">
        Ranked by priority — a combination of lead score and urgency, explained on each company&apos;s page.
      </p>
      {!result.success ? (
        <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {result.error}
        </div>
      ) : (
        <LeadList summaries={result.data} />
      )}
    </div>
  );
}
