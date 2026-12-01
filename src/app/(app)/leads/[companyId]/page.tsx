import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { ScoreBadge } from "@/components/lead-intelligence/score-badge";
import { ResearchTrigger } from "@/components/lead-intelligence/research-trigger";
import { PreCallBriefTrigger } from "@/components/lead-intelligence/pre-call-brief-trigger";
import { companyIdSchema } from "@/lib/validators/lead-intelligence";
import { computeLeadScore, computeUrgency, computePriority, countHiringSignals } from "@/lib/lead-intelligence/scoring";
import type { ScoreInputs } from "@/lib/lead-intelligence/scoring";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ companyId: string }>;
}): Promise<Metadata> {
  const { companyId } = await params;
  const parsedId = companyIdSchema.safeParse(companyId);
  if (!parsedId.success) return { title: "Lead — Vanessa" };

  const auth = await requireAuthenticatedUser();
  if (!auth) return { title: "Lead — Vanessa" };

  const { data } = await auth.supabase
    .from("companies")
    .select("name")
    .eq("id", parsedId.data)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  return { title: data ? `${data.name} — Leads — Vanessa` : "Lead — Vanessa" };
}

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ companyId: string }>;
}) {
  const { companyId } = await params;
  const parsedId = companyIdSchema.safeParse(companyId);
  if (!parsedId.success) notFound();

  const auth = await requireAuthenticatedUser();
  if (!auth) return null;
  const { supabase, user } = auth;

  const { data: company } = await supabase
    .from("companies")
    .select("*")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!company) notFound();

  const [{ data: lastInteraction }, { count: outstandingPromiseCount }, { count: outstandingFollowUpCount }, { data: contacts }, { data: recentInteractions }] =
    await Promise.all([
      supabase.from("interactions").select("occurred_at").eq("user_id", user.id).eq("company_id", company.id).order("occurred_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("promises").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("company_id", company.id).eq("status", "outstanding"),
      supabase.from("action_items").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("company_id", company.id).eq("status", "pending"),
      supabase.from("contacts").select("id, first_name, last_name").eq("user_id", user.id).eq("primary_company_id", company.id).limit(1),
      supabase.from("interactions").select("ai_buying_signals").eq("user_id", user.id).eq("company_id", company.id).gte("occurred_at", new Date(Date.now() - 90 * 86_400_000).toISOString()),
    ]);

  const recentHiringSignalCount = countHiringSignals(recentInteractions ?? []);

  const daysSinceLastInteraction = lastInteraction?.occurred_at
    ? Math.floor((Date.now() - new Date(lastInteraction.occurred_at).getTime()) / 86_400_000)
    : null;

  const inputs: ScoreInputs = {
    opportunityScore: company.ai_opportunity_score,
    relationshipScore: company.ai_relationship_score,
    daysSinceLastInteraction,
    outstandingPromiseCount: outstandingPromiseCount ?? 0,
    outstandingFollowUpCount: outstandingFollowUpCount ?? 0,
    recentHiringSignalCount,
  };
  const leadScore = computeLeadScore(inputs);
  const urgency = computeUrgency(inputs);
  const priority = computePriority(leadScore, urgency, inputs);

  const primaryContact = contacts?.[0] ?? null;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <Link href="/leads" className="mb-4 flex items-center gap-1 text-sm text-text-secondary hover:text-text-primary">
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        All leads
      </Link>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-text-primary">{company.name}</h1>
          {company.city && <p className="mt-1 text-sm text-text-secondary">{company.city}, {company.state}</p>}
        </div>
        <ResearchTrigger companyId={company.id} alreadyResearched={company.ai_last_researched_at !== null} />
      </div>

      <div className="mb-8 grid gap-3 sm:grid-cols-3">
        <ScoreBadge label="Lead score" metric={leadScore} />
        <ScoreBadge label="Urgency" metric={urgency} />
        <ScoreBadge label="Priority" metric={priority} />
      </div>

      {company.ai_suggested_opener && (
        <div className="mb-8 rounded-[8px] border border-ai/30 bg-ai/5 p-4">
          <p className="text-xs font-medium text-ai">AI research summary</p>
          <p className="mt-1 text-sm text-text-primary">{company.ai_summary}</p>
          {company.ai_likely_objections && Array.isArray(company.ai_likely_objections) && company.ai_likely_objections.length > 0 && (
            <div className="mt-2">
              <p className="text-xs text-text-secondary">Likely objections</p>
              <ul className="mt-1 flex flex-col gap-0.5">
                {(company.ai_likely_objections as string[]).map((o, i) => (
                  <li key={i} className="text-sm text-text-primary">• {o}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div>
        <h2 className="mb-3 text-sm font-semibold text-text-primary">Pre-call brief</h2>
        <PreCallBriefTrigger companyId={company.id} contactId={primaryContact?.id ?? null} />
      </div>
    </div>
  );
}
