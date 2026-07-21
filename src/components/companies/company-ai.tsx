import type { Company } from "@/types/company";

function ScoreRing({ label, score }: { label: string; score: number | null }) {
  if (score === null) return null;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-ai/40 text-sm font-semibold text-ai">
        {score}
      </div>
      <p className="text-center text-xs text-text-secondary">{label}</p>
    </div>
  );
}

/**
 * AI Insights section — Section 13.2's violet tint + AI pill, physically
 * separated from CompanyFacts rather than interleaved, per the Facts vs
 * AI rule (Master Spec Section 3 / 17.3): nothing here is a verified
 * fact, all of it is inference, and the visual boundary makes that
 * unambiguous at a glance.
 */
export function CompanyAI({ company }: { company: Company }) {
  const hasAnyInsight =
    company.ai_opportunity_score !== null ||
    company.ai_relationship_score !== null ||
    company.ai_summary !== null;

  return (
    <div className="rounded-[8px] border border-ai/30 bg-ai/5 p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-text-primary">AI Insights</h2>
        <span className="rounded-full bg-ai/15 px-2 py-0.5 text-xs font-medium text-ai">
          AI
        </span>
      </div>

      {!hasAnyInsight ? (
        <div className="flex flex-col items-center gap-2 py-6 text-center">
          <p className="text-sm text-text-secondary">
            No research yet. Run the Lead Research Agent to get an
            opportunity score, a suggested opener, and likely objections
            before your first call.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex justify-around">
            <ScoreRing label="Opportunity" score={company.ai_opportunity_score} />
            <ScoreRing label="Relationship" score={company.ai_relationship_score} />
            <ScoreRing label="Recruitment" score={company.ai_recruitment_score} />
          </div>

          {company.ai_summary && (
            <div>
              <p className="text-xs text-text-secondary">Summary</p>
              <p className="mt-1 text-sm text-text-primary">{company.ai_summary}</p>
            </div>
          )}

          {company.ai_suggested_opener && (
            <div>
              <p className="text-xs text-text-secondary">Suggested opener</p>
              <p className="mt-1 text-sm text-text-primary">
                {company.ai_suggested_opener}
              </p>
            </div>
          )}

          {company.ai_next_action && (
            <div>
              <p className="text-xs text-text-secondary">Next action</p>
              <p className="mt-1 text-sm text-text-primary">{company.ai_next_action}</p>
            </div>
          )}

          {Array.isArray(company.ai_likely_objections) &&
            company.ai_likely_objections.length > 0 && (
              <div>
                <p className="text-xs text-text-secondary">Likely objections</p>
                <ul className="mt-1 flex flex-col gap-1">
                  {(company.ai_likely_objections as string[]).map((objection, i) => (
                    <li key={i} className="text-sm text-text-primary">
                      · {objection}
                    </li>
                  ))}
                </ul>
              </div>
            )}
        </div>
      )}
    </div>
  );
}
