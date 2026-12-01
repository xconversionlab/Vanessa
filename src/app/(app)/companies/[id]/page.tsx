import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Brain, Target } from "lucide-react";
import { getCompany } from "@/actions/companies";
import { getRelationshipTimeline } from "@/actions/memory";
import { CompanyFacts } from "@/components/companies/company-facts";
import { CompanyAI } from "@/components/companies/company-ai";
import { RelationshipTimeline } from "@/components/memory/relationship-timeline";
import { CompanyDeactivateButton } from "@/components/companies/company-deactivate-button";
import { Button } from "@/components/ui/button";
import { LEAD_STAGE_LABELS } from "@/types/company";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const result = await getCompany(id);
  return { title: result.success ? `${result.data.name} — Vanessa` : "Company — Vanessa" };
}

export default async function CompanyProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [result, timelineResult] = await Promise.all([getCompany(id), getRelationshipTimeline(id, 1, 10)]);

  if (!result.success) {
    if (result.code === "NOT_FOUND") notFound();
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
        <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
          {result.error}
        </div>
      </div>
    );
  }

  const company = result.data;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-text-primary">{company.name}</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {LEAD_STAGE_LABELS[company.lead_stage]}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/leads/${company.id}`}>
            <Button variant="secondary" size="sm">
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              Lead intel
            </Button>
          </Link>
          <Link href={`/relationships/${company.id}`}>
            <Button variant="secondary" size="sm">
              <Brain className="h-3.5 w-3.5" aria-hidden="true" />
              Relationship
            </Button>
          </Link>
          <Link href={`/companies/${company.id}/edit`}>
            <Button variant="secondary" size="sm">
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
          </Link>
          <CompanyDeactivateButton companyId={company.id} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="order-2 lg:order-1">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-text-primary">Timeline</h2>
            <Link href={`/relationships/${company.id}`} className="text-xs text-accent-primary hover:underline">
              View full relationship history →
            </Link>
          </div>
          {timelineResult.success ? (
            <RelationshipTimeline events={timelineResult.data.events} />
          ) : (
            <p className="text-sm text-text-secondary">No history yet for this company.</p>
          )}
        </div>

        <div className="order-1 flex flex-col gap-4 lg:order-2">
          <CompanyFacts company={company} />
          <CompanyAI company={company} />
        </div>
      </div>
    </div>
  );
}
