"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { approveCompanyUpdates, approveContactUpdates } from "@/actions/process";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import type { ProcessCallResult } from "@/types/process";

type Tab = "notes" | "actions" | "emails" | "coaching" | "updates" | "audit";

const TAB_LABELS: Record<Tab, string> = {
  notes: "CRM Notes",
  actions: "Action Items",
  emails: "Follow-up Emails",
  coaching: "Coaching",
  updates: "Company Updates",
  audit: "Audit",
};

/**
 * Results view — Master Spec's "Results shown in tabs... Facts clearly
 * separated from AI Insights... Relationship updates clearly visible."
 * Every tab here reflects data that is ALREADY durably saved (Universal
 * Processing Contract Stage 6: deliverables are persisted in Stage 5,
 * not re-computed for display) — closing this view loses nothing.
 */
export function ProcessorResults({ result }: { result: ProcessCallResult }) {
  const [tab, setTab] = useState<Tab>("notes");

  const failedStages = result.stages.filter((s) => s.status !== "success");

  return (
    <div className="flex flex-col gap-4">
      {failedStages.length > 0 && (
        <div className="flex items-start gap-3 rounded-[8px] border border-warning/30 bg-warning/5 p-4 text-sm text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium">The call was saved, but some steps didn&apos;t complete:</p>
            <ul className="mt-1 list-inside list-disc">
              {failedStages.map((s) => (
                <li key={s.stage}>
                  {TAB_LABELS[stageTabMap(s.stage)] ?? s.stage}: {s.message ?? s.status}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="flex gap-1 overflow-x-auto border-b border-border">
        {(Object.keys(TAB_LABELS) as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              "shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              tab === t
                ? "border-accent-primary text-accent-primary"
                : "border-transparent text-text-secondary hover:text-text-primary"
            )}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      <div>
        {tab === "notes" && <NotesTab result={result} />}
        {tab === "actions" && <ActionsTab result={result} />}
        {tab === "emails" && <EmailsTab result={result} />}
        {tab === "coaching" && <CoachingTab result={result} />}
        {tab === "updates" && <UpdatesTab result={result} />}
        {tab === "audit" && <AuditTab result={result} />}
      </div>
    </div>
  );
}

function stageTabMap(stage: string): Tab {
  if (stage === "email") return "emails";
  if (stage === "coaching") return "coaching";
  return "notes";
}

function NotesTab({ result }: { result: ProcessCallResult }) {
  const cp = result.callProcessing;
  if (!cp) {
    return <EmptyState message="Call analysis didn't complete — see the warning above." />;
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-[8px] border border-border bg-surface p-4">
        <p className="text-xs text-text-secondary">Summary</p>
        <p className="mt-1 text-sm text-text-primary">{cp.summary}</p>
      </div>
      <div className="rounded-[8px] border border-border bg-surface p-4">
        <p className="text-xs text-text-secondary">CRM Notes</p>
        <p className="mt-1 whitespace-pre-wrap text-sm text-text-primary">{cp.crm_notes}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TagList label="Pain points" items={cp.pain_points} />
        <TagList label="Buying signals" items={cp.buying_signals} />
        <TagList label="Objections" items={cp.objections} />
        <TagList label="Promises made" items={cp.promises_made} />
      </div>
      <div className="flex items-center gap-4 rounded-[8px] border border-ai/30 bg-ai/5 p-4">
        <span className="rounded-full bg-ai/15 px-2 py-0.5 text-xs font-medium text-ai">AI</span>
        <div className="flex gap-6 text-sm">
          <span className="text-text-secondary">Sentiment: <span className="text-text-primary">{cp.sentiment}</span></span>
          <span className="text-text-secondary">Interest: <span className="text-text-primary">{cp.interest_level}/100</span></span>
          <span className="text-text-secondary">Confidence: <span className="text-text-primary">{cp.confidence}%</span></span>
        </div>
      </div>
    </div>
  );
}

function TagList({ label, items }: { label: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="mb-1 text-xs text-text-secondary">{label}</p>
      <ul className="flex flex-col gap-1">
        {items.map((item, i) => (
          <li key={i} className="text-sm text-text-primary">· {item}</li>
        ))}
      </ul>
    </div>
  );
}

function ActionsTab({ result }: { result: ProcessCallResult }) {
  if (result.actionItems.length === 0) {
    return <EmptyState message="No action items were generated for this call." />;
  }
  return (
    <div className="flex flex-col gap-2">
      {result.actionItems.map((item) => (
        <div key={item.id} className="rounded-[8px] border border-border bg-surface p-4">
          <p className="text-sm font-medium text-text-primary">{item.title}</p>
          {item.description && <p className="mt-1 text-sm text-text-secondary">{item.description}</p>}
          <div className="mt-2 flex gap-3 text-xs text-text-secondary">
            {item.due_date && <span>Due {item.due_date}</span>}
            <span>Priority {item.priority}</span>
            {item.action_type && <span>{item.action_type.replace(/_/g, " ")}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

function EmailsTab({ result }: { result: ProcessCallResult }) {
  if (result.emails.length === 0) {
    return <EmptyState message="Follow-up emails didn't generate — see the warning above." />;
  }
  return (
    <div className="flex flex-col gap-3">
      {result.emails.map((email) => (
        <details key={email.id} className="rounded-[8px] border border-border bg-surface p-4">
          <summary className="cursor-pointer text-sm font-medium capitalize text-text-primary">
            {email.variant}
          </summary>
          {email.subject && <p className="mt-2 text-sm font-medium text-text-primary">{email.subject}</p>}
          <p className="mt-1 whitespace-pre-wrap text-sm text-text-secondary">{email.body}</p>
        </details>
      ))}
    </div>
  );
}

function CoachingTab({ result }: { result: ProcessCallResult }) {
  if (!result.coachingSummary) {
    return <EmptyState message="Coaching didn't generate for this call — see the warning above." />;
  }
  const summary = result.coachingSummary;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-[8px] border border-ai/30 bg-ai/5 p-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-ai/40 text-lg font-semibold text-ai">
          {summary.overall_score}
        </div>
        <p className="text-sm text-text-primary">{summary.specific_coaching}</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {result.coachingScores.map((s) => (
          <div key={s.id} className="rounded-[8px] border border-border bg-surface p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium capitalize text-text-primary">{s.dimension}</span>
              <span className="text-sm text-ai">{s.score}/10</span>
            </div>
            <p className="mt-1 text-xs text-text-secondary">{s.explanation}</p>
          </div>
        ))}
      </div>
      {summary.best_moment && (
        <div>
          <p className="text-xs text-text-secondary">Best moment</p>
          <p className="mt-1 text-sm text-text-primary">{summary.best_moment}</p>
        </div>
      )}
      {summary.missed_opportunity && (
        <div>
          <p className="text-xs text-text-secondary">Missed opportunity</p>
          <p className="mt-1 text-sm text-text-primary">{summary.missed_opportunity}</p>
        </div>
      )}
    </div>
  );
}

function UpdatesTab({ result }: { result: ProcessCallResult }) {
  const hasCompanyUpdates = result.companyUpdatesProposal && Object.keys(result.companyUpdatesProposal).length > 0;
  const hasContactUpdates = result.contactUpdatesProposal && Object.keys(result.contactUpdatesProposal).length > 0;

  if (!hasCompanyUpdates && !hasContactUpdates) {
    return <EmptyState message="The AI didn't propose any fact changes from this call." />;
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-text-secondary">
        These are proposed changes based on this call. Nothing is applied to your
        company/contact records until you approve it here.
      </p>
      {hasCompanyUpdates && (
        <ProposalCard
          title="Company updates"
          proposal={result.companyUpdatesProposal!}
          onApprove={() => approveCompanyUpdates(result.interaction.id)}
        />
      )}
      {hasContactUpdates && (
        <ProposalCard
          title="Contact updates"
          proposal={result.contactUpdatesProposal!}
          onApprove={() => approveContactUpdates(result.interaction.id)}
        />
      )}
    </div>
  );
}

function ProposalCard({
  title,
  proposal,
  onApprove,
}: {
  title: string;
  proposal: Record<string, unknown>;
  onApprove: () => Promise<{ success: boolean; error?: string }>;
}) {
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const entries = Object.entries(proposal).filter(([, v]) => v !== null && v !== undefined);
  if (entries.length === 0) return null;

  function handleApprove() {
    setError(null);
    startTransition(async () => {
      const result = await onApprove();
      if (!result.success) {
        setError(result.error ?? "Couldn't apply the updates");
        return;
      }
      setApplied(true);
    });
  }

  return (
    <div className="rounded-[8px] border border-ai/30 bg-ai/5 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-ai/15 px-2 py-0.5 text-xs font-medium text-ai">AI</span>
          <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
        </div>
        {applied ? (
          <span className="flex items-center gap-1 text-sm text-success">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Applied
          </span>
        ) : (
          <Button size="sm" isLoading={isPending} onClick={handleApprove}>
            Approve &amp; apply
          </Button>
        )}
      </div>
      <dl className="grid gap-2 sm:grid-cols-2">
        {entries.map(([key, value]) => (
          <div key={key}>
            <dt className="text-xs text-text-secondary">{key.replace(/_/g, " ")}</dt>
            <dd className="text-sm text-text-primary">{String(value)}</dd>
          </div>
        ))}
      </dl>
      {error && (
        <p className="mt-2 flex items-center gap-1 text-sm text-danger">
          <XCircle className="h-4 w-4" aria-hidden="true" /> {error}
        </p>
      )}
    </div>
  );
}

function AuditTab({ result }: { result: ProcessCallResult }) {
  return (
    <div className="flex flex-col gap-2 text-sm text-text-secondary">
      <p>Interaction ID: <span className="font-mono text-text-primary">{result.interaction.id}</span></p>
      <p className="mb-2">Every AI call made while processing this interaction is logged with its
        model, prompt version, token usage, cost, and validation result.</p>
      <div className="flex flex-col gap-1">
        {result.stages.map((s) => (
          <div key={s.stage} className="flex items-center gap-2 rounded-[8px] border border-border bg-surface px-3 py-2">
            {s.status === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
            )}
            <span className="capitalize text-text-primary">{s.stage.replace(/_/g, " ")}</span>
            <span className="text-xs">{s.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-[8px] border border-border bg-surface p-8 text-center text-sm text-text-secondary">
      {message}
    </div>
  );
}
