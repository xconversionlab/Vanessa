import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus, Upload } from "lucide-react";
import { getCompanies } from "@/actions/companies";
import { CompanyCard } from "@/components/companies/company-card";
import { CompanyFilters } from "@/components/companies/company-filters";
import { Button } from "@/components/ui/button";
import type { CompanyFilters as CompanyFiltersType } from "@/types/company";

export const metadata: Metadata = { title: "Companies — Vanessa" };

async function CompanyList({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; companyType?: string; leadStage?: string }>;
}) {
  const resolvedParams = await searchParams;
  const filters: CompanyFiltersType = {
    search: resolvedParams.search,
    companyType: resolvedParams.companyType as CompanyFiltersType["companyType"],
    leadStage: resolvedParams.leadStage as CompanyFiltersType["leadStage"],
  };

  const result = await getCompanies(filters);

  if (!result.success) {
    return (
      <div className="rounded-[8px] border border-danger/30 bg-danger/5 p-6 text-sm text-danger">
        {result.error}
      </div>
    );
  }

  if (result.data.length === 0) {
    const hasFilters = Boolean(resolvedParams.search || resolvedParams.companyType || resolvedParams.leadStage);
    return (
      <div className="flex flex-col items-center gap-3 rounded-[8px] border border-border bg-surface py-16 text-center">
        <p className="text-text-primary">
          {hasFilters ? "No companies match those filters." : "No companies yet."}
        </p>
        {!hasFilters && (
          <Link href="/companies/new">
            <Button size="sm">Add your first company</Button>
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {result.data.map((company) => (
        <CompanyCard key={company.id} company={company} />
      ))}
    </div>
  );
}

export default function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; companyType?: string; leadStage?: string }>;
}) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-text-primary">Companies</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/companies/import">
            <Button size="sm" variant="secondary">
              <Upload className="h-4 w-4" aria-hidden="true" />
              Import
            </Button>
          </Link>
          <Link href="/companies/new">
            <Button size="sm">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add company
            </Button>
          </Link>
        </div>
      </div>

      <div className="mb-6">
        <Suspense>
          <CompanyFilters />
        </Suspense>
      </div>

      <Suspense fallback={<CompanyListSkeleton />}>
        <CompanyList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function CompanyListSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-28 animate-pulse rounded-[8px] border border-border bg-surface" />
      ))}
    </div>
  );
}
