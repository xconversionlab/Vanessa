import { Mail, MailOpen, MousePointerClick, AlertTriangle, MessageSquare, Clock } from "lucide-react";
import type { EmailAnalytics as EmailAnalyticsType } from "@/types/email";

const METRICS: {
  key: keyof EmailAnalyticsType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  isPercent?: boolean;
}[] = [
  { key: "sent", label: "Sent", icon: Mail },
  { key: "openRate", label: "Open rate", icon: MailOpen, isPercent: true },
  { key: "clickRate", label: "Click rate", icon: MousePointerClick, isPercent: true },
  { key: "bounceRate", label: "Bounce rate", icon: AlertTriangle, isPercent: true },
  { key: "replyRate", label: "Reply rate", icon: MessageSquare, isPercent: true },
];

/** Analytics dashboard (Module 8): sent/delivered/open/click/bounce/
 * reply rate, time to reply — computed server-side in getEmailAnalytics
 * from real emails/email_events data, not estimated. */
export function EmailAnalyticsDashboard({ analytics }: { analytics: EmailAnalyticsType }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {METRICS.map((m) => (
          <div key={m.key} className="flex flex-col gap-1 rounded-[8px] border border-border bg-surface p-4">
            <div className="flex items-center gap-1.5 text-text-secondary">
              <m.icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="text-xs">{m.label}</span>
            </div>
            <p className="text-xl font-bold text-text-primary">
              {analytics[m.key]}
              {m.isPercent ? "%" : ""}
            </p>
          </div>
        ))}
      </div>

      {analytics.avgTimeToReplyHours !== null && (
        <div className="flex items-center gap-2 rounded-[8px] border border-border bg-surface p-4 text-sm">
          <Clock className="h-4 w-4 text-text-secondary" aria-hidden="true" />
          <span className="text-text-primary">
            Average time to reply: <strong>{formatHours(analytics.avgTimeToReplyHours)}</strong>
          </span>
        </div>
      )}

      {analytics.sent === 0 && (
        <p className="py-8 text-center text-sm text-text-secondary">
          No emails sent yet — analytics will populate once you start sending.
        </p>
      )}
    </div>
  );
}

function formatHours(hours: number): string {
  if (hours < 1) return `${Math.round(hours * 60)} minutes`;
  if (hours < 24) return `${Math.round(hours * 10) / 10} hours`;
  return `${Math.round((hours / 24) * 10) / 10} days`;
}
