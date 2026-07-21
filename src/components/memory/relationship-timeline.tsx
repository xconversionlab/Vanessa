import { Phone, Mail, TrendingUp, TrendingDown, RefreshCw, GraduationCap } from "lucide-react";
import type { TimelineEvent } from "@/types/memory";

const TYPE_ICON: Record<TimelineEvent["type"], React.ComponentType<{ className?: string }>> = {
  interaction: Phone,
  email: Mail,
  fact_change: RefreshCw,
  score_change: TrendingUp,
  coaching: GraduationCap,
};

const TYPE_TONE: Record<TimelineEvent["type"], string> = {
  interaction: "text-accent-primary bg-accent-primary/10",
  email: "text-accent-primary bg-accent-primary/10",
  fact_change: "text-warning bg-warning/10",
  score_change: "text-success bg-success/10",
  coaching: "text-ai bg-ai/10",
};

/** Rich chronological timeline (Module 10) — merges interactions, fact
 * changes, relationship score changes, emails, and coaching completion
 * into one ordered list, each event carrying its date, type, summary,
 * and a link to the underlying record. */
export function RelationshipTimeline({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) {
    return <p className="py-8 text-center text-sm text-text-secondary">No history yet for this relationship.</p>;
  }

  return (
    <div className="flex flex-col gap-1">
      {events.map((event) => {
        const Icon = TYPE_ICON[event.type];
        const isScoreDrop =
          event.type === "score_change" &&
          typeof event.data === "object" &&
          event.data !== null &&
          "score" in event.data &&
          "previous_score" in event.data &&
          (event.data as { score: number; previous_score: number | null }).previous_score !== null &&
          (event.data as { score: number; previous_score: number }).score <
            (event.data as { score: number; previous_score: number }).previous_score;

        return (
          <div key={event.id} className="flex gap-3 border-l-2 border-border pb-4 pl-4 last:pb-0">
            <div className={`-ml-[calc(1rem+9px)] mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${TYPE_TONE[event.type]}`}>
              {isScoreDrop ? <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" /> : <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
            </div>
            <div className="flex-1 pb-1">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium capitalize text-text-primary">{event.title}</p>
                <time className="text-xs text-text-secondary">{new Date(event.occurredAt).toLocaleDateString()}</time>
              </div>
              {event.summary && <p className="mt-0.5 text-sm text-text-secondary">{event.summary}</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
