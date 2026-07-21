import type { Contact } from "@/types/contact";

/** Same violet-tinted AI Insights pattern as CompanyAI (Module 3). */
export function ContactAI({ contact }: { contact: Contact }) {
  const hasAnyInsight =
    contact.ai_relationship_score !== null ||
    contact.ai_summary !== null ||
    contact.ai_communication_style !== null;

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
            No insight yet. Once you process a few calls with this
            contact, Vanessa will learn their communication style and
            suggest how to approach them.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {contact.ai_relationship_score !== null && (
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-ai/40 text-sm font-semibold text-ai">
                {contact.ai_relationship_score}
              </div>
              <p className="text-sm text-text-secondary">Relationship score</p>
            </div>
          )}

          {contact.ai_communication_style && (
            <div>
              <p className="text-xs text-text-secondary">Communication style</p>
              <p className="mt-1 text-sm text-text-primary">
                {contact.ai_communication_style}
              </p>
            </div>
          )}

          {contact.ai_summary && (
            <div>
              <p className="text-xs text-text-secondary">Summary</p>
              <p className="mt-1 text-sm text-text-primary">{contact.ai_summary}</p>
            </div>
          )}

          {contact.ai_recommended_approach && (
            <div>
              <p className="text-xs text-text-secondary">Recommended approach</p>
              <p className="mt-1 text-sm text-text-primary">
                {contact.ai_recommended_approach}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
