import { Phone, AlertCircle, MessageCircle, Target, ArrowRight, ShieldAlert } from "lucide-react";
import type { PreCallBriefResult } from "@/lib/ai/schemas/pre-call-brief";

/**
 * Pre-Call Brief display (Module 11). Explicitly separates Facts (what
 * actually happened — timeline, hiring status, fleet info) from AI
 * Interpretation (pain points, what changed) from Recommendations
 * (opener, questions, talking points, next best action) — this
 * delivery's own "clearly separate: Facts / AI Interpretation /
 * Recommendations" requirement, enforced as three visually distinct
 * sections, not just prose.
 */
export function PreCallBriefCard({ brief }: { brief: PreCallBriefResult }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-text-primary">{brief.company_name}</h2>
          {brief.contact_name && <p className="text-sm text-text-secondary">Calling {brief.contact_name}</p>}
        </div>
        <div className="flex items-center gap-1.5 rounded-full bg-ai/15 px-3 py-1 text-xs font-medium text-ai">
          {brief.confidence}% confidence
        </div>
      </div>

      {/* FACTS */}
      <section className="rounded-[8px] border border-border bg-surface p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text-primary">Facts</h3>
          <span className="rounded-full bg-fact/15 px-2 py-0.5 text-xs font-medium text-fact">FACT</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-xs text-text-secondary">Relationship timeline</p>
            <p className="text-sm text-text-primary">{brief.timeline_summary}</p>
          </div>
          <div>
            <p className="text-xs text-text-secondary">Hiring status</p>
            <p className="text-sm text-text-primary">{brief.hiring_status}</p>
          </div>
          <div>
            <p className="text-xs text-text-secondary">Fleet</p>
            <p className="text-sm text-text-primary">{brief.fleet_info}</p>
          </div>
        </div>
      </section>

      {/* AI INTERPRETATION */}
      <section className="rounded-[8px] border border-ai/30 bg-ai/5 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text-primary">AI Interpretation</h3>
          <span className="rounded-full bg-ai/15 px-2 py-0.5 text-xs font-medium text-ai">AI</span>
        </div>
        <div className="flex flex-col gap-3">
          {brief.pain_points.length > 0 && (
            <div>
              <p className="mb-1 flex items-center gap-1 text-xs text-text-secondary">
                <AlertCircle className="h-3 w-3" aria-hidden="true" />
                Pain points
              </p>
              <ul className="flex flex-col gap-1">
                {brief.pain_points.map((p, i) => (
                  <li key={i} className="text-sm text-text-primary">• {p}</li>
                ))}
              </ul>
            </div>
          )}
          {brief.what_changed.length > 0 && (
            <div>
              <p className="mb-1 text-xs text-text-secondary">What&apos;s changed recently</p>
              <ul className="flex flex-col gap-1">
                {brief.what_changed.map((c, i) => (
                  <li key={i} className="text-sm text-text-primary">• {c}</li>
                ))}
              </ul>
            </div>
          )}
          {brief.things_not_to_mention.length > 0 && (
            <div className="rounded-[6px] bg-danger/5 p-2.5">
              <p className="mb-1 flex items-center gap-1 text-xs font-medium text-danger">
                <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                Avoid mentioning
              </p>
              <ul className="flex flex-col gap-1">
                {brief.things_not_to_mention.map((t, i) => (
                  <li key={i} className="text-sm text-text-primary">• {t}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* RECOMMENDATIONS */}
      <section className="rounded-[8px] border border-accent-primary/30 bg-accent-primary/5 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text-primary">Recommendations</h3>
          <span className="rounded-full bg-accent-primary/15 px-2 py-0.5 text-xs font-medium text-accent-primary">
            SUGGESTED
          </span>
        </div>
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-2">
            <Phone className="mt-0.5 h-4 w-4 shrink-0 text-accent-primary" aria-hidden="true" />
            <div>
              <p className="text-xs text-text-secondary">Suggested opener</p>
              <p className="text-sm text-text-primary">{brief.suggested_opener}</p>
            </div>
          </div>

          {brief.questions_to_ask.length > 0 && (
            <div className="flex items-start gap-2">
              <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent-primary" aria-hidden="true" />
              <div>
                <p className="text-xs text-text-secondary">Discovery questions</p>
                <ul className="flex flex-col gap-1">
                  {brief.questions_to_ask.map((q, i) => (
                    <li key={i} className="text-sm text-text-primary">• {q}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {brief.recommended_talking_points.length > 0 && (
            <div className="flex items-start gap-2">
              <Target className="mt-0.5 h-4 w-4 shrink-0 text-accent-primary" aria-hidden="true" />
              <div>
                <p className="text-xs text-text-secondary">Talking points</p>
                <ul className="flex flex-col gap-1">
                  {brief.recommended_talking_points.map((t, i) => (
                    <li key={i} className="text-sm text-text-primary">• {t}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {brief.next_best_action && (
            <div className="flex items-start gap-2 border-t border-accent-primary/20 pt-3">
              <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-accent-primary" aria-hidden="true" />
              <div>
                <p className="text-xs text-text-secondary">Next best action</p>
                <p className="text-sm font-medium text-text-primary">{brief.next_best_action}</p>
                {brief.recommended_follow_up_objective && (
                  <p className="text-sm text-text-secondary">{brief.recommended_follow_up_objective}</p>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
