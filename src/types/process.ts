import type { Database } from "@/types/database";
import type { CallProcessingResult } from "@/lib/ai/schemas/call-processing";
import type { EmailGenerationResult } from "@/lib/ai/schemas/email-generation";
import type { CoachingResult } from "@/lib/ai/schemas/coaching";
import type { Email } from "@/types/email";

export type Interaction = Database["public"]["Tables"]["interactions"]["Row"];
export type ActionItem = Database["public"]["Tables"]["action_items"]["Row"];
export type CoachingScore = Database["public"]["Tables"]["coaching_scores"]["Row"];
export type CoachingSummary = Database["public"]["Tables"]["coaching_summaries"]["Row"];
export type AIRequest = Database["public"]["Tables"]["ai_requests"]["Row"];

export interface ProcessCallInput {
  transcript: string;
  summary?: string;
  company_id: string;
  contact_id?: string | null;
  channel?: Database["public"]["Enums"]["channel"];
  occurred_at?: string;
}

/** Per-stage outcome, surfaced to the UI so a partial failure (Universal
 * Processing Contract Stage 8) is visible without hiding what DID work. */
export interface StageStatus {
  stage: "call_analysis" | "relationship" | "email" | "coaching";
  status: "success" | "validation_error" | "api_error" | "timeout" | "rate_limited" | "skipped";
  message: string | null;
}

export interface ProcessCallResult {
  interaction: Interaction;
  actionItems: ActionItem[];
  emails: Email[];
  coachingScores: CoachingScore[];
  coachingSummary: CoachingSummary | null;
  callProcessing: CallProcessingResult | null;
  emailGeneration: EmailGenerationResult | null;
  coaching: CoachingResult | null;
  companyUpdatesProposal: Record<string, unknown> | null;
  contactUpdatesProposal: Record<string, unknown> | null;
  stages: StageStatus[];
  auditRequestIds: string[];
}
