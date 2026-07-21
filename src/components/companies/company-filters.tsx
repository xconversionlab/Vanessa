"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { COMPANY_TYPE_LABELS, LEAD_STAGE_ORDER, LEAD_STAGE_LABELS } from "@/types/company";
import { useTransition } from "react";

/**
 * Filter bar for the companies list. Reads/writes URL search params so
 * filters are shareable/bookmarkable and survive a page refresh — no
 * client-only filter state that resets on navigation.
 */
export function CompanyFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  function setParam(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`);
    });
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary"
          aria-hidden="true"
        />
        <Input
          defaultValue={searchParams.get("search") ?? ""}
          onChange={(e) => setParam("search", e.target.value)}
          placeholder="Search companies…"
          className="pl-9"
          aria-label="Search companies"
        />
      </div>

      <select
        defaultValue={searchParams.get("companyType") ?? ""}
        onChange={(e) => setParam("companyType", e.target.value)}
        className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        aria-label="Filter by company type"
      >
        <option value="">All types</option>
        {Object.entries(COMPANY_TYPE_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>

      <select
        defaultValue={searchParams.get("leadStage") ?? ""}
        onChange={(e) => setParam("leadStage", e.target.value)}
        className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        aria-label="Filter by stage"
      >
        <option value="">All stages</option>
        {LEAD_STAGE_ORDER.map((stage) => (
          <option key={stage} value={stage}>
            {LEAD_STAGE_LABELS[stage]}
          </option>
        ))}
      </select>
    </div>
  );
}
