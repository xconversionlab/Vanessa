import Link from "next/link";
import { Building2, MapPin } from "lucide-react";
import type { Company } from "@/types/company";
import { COMPANY_TYPE_LABELS, LEAD_STAGE_LABELS } from "@/types/company";
import { cn } from "@/lib/utils/cn";

const STAGE_TONE: Record<string, string> = {
  raw: "bg-surface-elevated text-text-secondary",
  researched: "bg-accent-secondary/15 text-accent-secondary",
  contacted: "bg-accent-primary/15 text-accent-primary",
  engaged: "bg-accent-primary/15 text-accent-primary",
  qualified: "bg-success/15 text-success",
  proposal_sent: "bg-warning/15 text-warning",
  negotiating: "bg-warning/15 text-warning",
  won: "bg-success/15 text-success",
  lost: "bg-danger/15 text-danger",
  churned: "bg-danger/15 text-danger",
  inactive: "bg-surface-elevated text-text-secondary",
};

export function CompanyCard({ company }: { company: Company }) {
  const location = [company.city, company.state].filter(Boolean).join(", ");

  return (
    <Link
      href={`/companies/${company.id}`}
      className="flex flex-col gap-3 rounded-[8px] border border-border bg-surface p-4 transition-colors hover:border-accent-primary/50"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-surface-elevated text-text-secondary">
            <Building2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-medium text-text-primary">{company.name}</h3>
            <p className="text-sm text-text-secondary">
              {COMPANY_TYPE_LABELS[company.company_type]}
            </p>
          </div>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
            STAGE_TONE[company.lead_stage]
          )}
        >
          {LEAD_STAGE_LABELS[company.lead_stage]}
        </span>
      </div>

      <div className="flex items-center justify-between text-sm text-text-secondary">
        {location ? (
          <span className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            {location}
          </span>
        ) : (
          <span />
        )}
        {company.ai_opportunity_score !== null && (
          <span className="flex items-center gap-1.5 rounded-full bg-ai/10 px-2 py-0.5 text-xs font-medium text-ai">
            AI · {company.ai_opportunity_score}/100
          </span>
        )}
      </div>
    </Link>
  );
}
