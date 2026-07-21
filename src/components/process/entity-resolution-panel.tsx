"use client";

import { useState, useTransition } from "react";
import { Sparkles, CheckCircle2, HelpCircle } from "lucide-react";
import { resolveEntities } from "@/actions/process";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

interface CompanyCandidate {
  id: string;
  name: string;
  confidence: number;
  signal: string;
}
interface ContactCandidate {
  id: string;
  name: string;
  confidence: number;
  signal: string;
}

/**
 * Stage 0 of the Universal Processing Contract (Master Spec Section 18)
 * surfaced in the UI: runs deterministic entity resolution against the
 * pasted transcript and either auto-fills the company/contact selectors
 * (high confidence, exactly one match) or presents candidates to choose
 * from (ambiguous) — never silently picks when uncertain, never
 * silently creates a duplicate (Section 18.1).
 */
export function EntityResolutionPanel({
  transcript,
  summary,
  onCompanyResolved,
  onContactResolved,
}: {
  transcript: string;
  summary: string;
  onCompanyResolved: (companyId: string, companyName: string) => void;
  onContactResolved: (contactId: string, contactName: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [companyMatch, setCompanyMatch] = useState<
    { auto: CompanyCandidate | null; candidates: CompanyCandidate[] } | null
  >(null);
  const [contactMatch, setContactMatch] = useState<
    { auto: ContactCandidate | null; candidates: ContactCandidate[] } | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  function handleDetect() {
    setError(null);
    startTransition(async () => {
      const result = await resolveEntities(transcript, summary);
      if (!result.success) {
        setError(result.error);
        return;
      }

      const companyCandidates = result.data.company.candidates.map((c) => ({
        id: c.company.id,
        name: c.company.name,
        confidence: c.confidence,
        signal: c.signal,
      }));
      const companyAuto = result.data.company.autoMatch
        ? {
            id: result.data.company.autoMatch.company.id,
            name: result.data.company.autoMatch.company.name,
            confidence: result.data.company.autoMatch.confidence,
            signal: result.data.company.autoMatch.signal,
          }
        : null;
      setCompanyMatch({ auto: companyAuto, candidates: companyCandidates });
      if (companyAuto) onCompanyResolved(companyAuto.id, companyAuto.name);

      const contactCandidates = result.data.contact.candidates.map((c) => ({
        id: c.contact.id,
        name: [c.contact.first_name, c.contact.last_name].filter(Boolean).join(" "),
        confidence: c.confidence,
        signal: c.signal,
      }));
      const contactAuto = result.data.contact.autoMatch
        ? {
            id: result.data.contact.autoMatch.contact.id,
            name: [result.data.contact.autoMatch.contact.first_name, result.data.contact.autoMatch.contact.last_name]
              .filter(Boolean)
              .join(" "),
            confidence: result.data.contact.autoMatch.confidence,
            signal: result.data.contact.autoMatch.signal,
          }
        : null;
      setContactMatch({ auto: contactAuto, candidates: contactCandidates });
      if (contactAuto) onContactResolved(contactAuto.id, contactAuto.name);
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-[8px] border border-ai/30 bg-ai/5 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-ai" aria-hidden="true" />
          <span className="text-sm font-medium text-text-primary">
            Smart entity resolution
          </span>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          isLoading={isPending}
          disabled={transcript.trim().length < 10}
          onClick={handleDetect}
        >
          Detect from transcript
        </Button>
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      {companyMatch && (
        <MatchSummary
          label="Company"
          auto={companyMatch.auto}
          candidates={companyMatch.candidates}
          onPick={(id, name) => onCompanyResolved(id, name)}
        />
      )}

      {contactMatch && (
        <MatchSummary
          label="Contact"
          auto={contactMatch.auto}
          candidates={contactMatch.candidates}
          onPick={(id, name) => onContactResolved(id, name)}
        />
      )}

      <p className="text-xs text-text-secondary">
        Detects a callback number, DOT number, or email in the transcript
        and matches it against your existing companies and contacts.
        Never creates a duplicate silently — pick a match below or leave
        the selectors on &quot;create new.&quot;
      </p>
    </div>
  );
}

function MatchSummary({
  label,
  auto,
  candidates,
  onPick,
}: {
  label: string;
  auto: CompanyCandidate | ContactCandidate | null;
  candidates: (CompanyCandidate | ContactCandidate)[];
  onPick: (id: string, name: string) => void;
}) {
  if (auto) {
    return (
      <div className="flex items-center gap-2 rounded-[6px] bg-success/10 px-3 py-2 text-sm">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
        <span className="text-text-primary">
          {label} matched: <strong>{auto.name}</strong>{" "}
          <span className="text-text-secondary">
            ({auto.signal.replace("_", " ")}, {auto.confidence}% confidence)
          </span>
        </span>
      </div>
    );
  }

  if (candidates.length > 0) {
    return (
      <div className="flex flex-col gap-2 rounded-[6px] bg-warning/10 px-3 py-2">
        <div className="flex items-center gap-2 text-sm text-text-primary">
          <HelpCircle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          Multiple possible {label.toLowerCase()} matches — which one?
        </div>
        <div className="flex flex-wrap gap-2">
          {candidates.slice(0, 5).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onPick(c.id, c.name)}
              className={cn(
                "rounded-full border border-border bg-surface px-3 py-1 text-xs text-text-primary",
                "hover:border-accent-primary/50"
              )}
            >
              {c.name} · {c.confidence}%
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <p className="text-sm text-text-secondary">
      No {label.toLowerCase()} match found — select or create one below.
    </p>
  );
}
