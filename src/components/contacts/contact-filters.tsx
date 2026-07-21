"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { CONTACT_ROLE_LABELS } from "@/types/contact";
import { useTransition } from "react";

/** Same URL-param-sync pattern as CompanyFilters (Module 3). */
export function ContactFilters() {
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
          placeholder="Search contacts…"
          className="pl-9"
          aria-label="Search contacts"
        />
      </div>

      <select
        defaultValue={searchParams.get("role") ?? ""}
        onChange={(e) => setParam("role", e.target.value)}
        className="h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary"
        aria-label="Filter by role"
      >
        <option value="">All roles</option>
        {Object.entries(CONTACT_ROLE_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}
