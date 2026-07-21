import type { Database } from "@/types/database";

export type Email = Database["public"]["Tables"]["emails"]["Row"];
export type EmailUpdate = Database["public"]["Tables"]["emails"]["Update"];
export type EmailTemplate = Database["public"]["Tables"]["email_templates"]["Row"];
export type EmailTemplateUpdate = Database["public"]["Tables"]["email_templates"]["Update"];
export type EmailQueueRow = Database["public"]["Tables"]["email_queue"]["Row"];
export type EmailEvent = Database["public"]["Tables"]["email_events"]["Row"];

export const EMAIL_STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  queued: "Queued",
  sending: "Sending",
  sent: "Sent",
  delivered: "Delivered",
  opened: "Opened",
  clicked: "Clicked",
  bounced: "Bounced",
  complained: "Complained",
  failed: "Failed",
  cancelled: "Cancelled",
};

export interface EmailAnalytics {
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  bounced: number;
  replied: number;
  openRate: number;
  clickRate: number;
  bounceRate: number;
  replyRate: number;
  avgTimeToReplyHours: number | null;
}

export interface TemplatePerformance {
  templateId: string;
  templateName: string;
  sentCount: number;
  openRate: number;
  clickRate: number;
}
