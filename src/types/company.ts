import type { Database } from "@/types/database";

/**
 * Domain types for companies. Every field traces back to a real
 * database.ts column (Development-Guide.md's TypeScript Rules) — this
 * file re-exports the generated Row type under a friendlier name rather
 * than redefining the shape by hand, so the two can never drift apart.
 */
export type Company = Database["public"]["Tables"]["companies"]["Row"];
export type CompanyInsert = Database["public"]["Tables"]["companies"]["Insert"];
export type CompanyUpdate = Database["public"]["Tables"]["companies"]["Update"];

export type CompanyType = Database["public"]["Enums"]["company_type"];
export type LeadStage = Database["public"]["Enums"]["lead_stage"];
export type DataSource = Database["public"]["Enums"]["data_source"];

export const COMPANY_TYPE_LABELS: Record<CompanyType, string> = {
  amazon_dsp: "Amazon DSP",
  amazon_freight: "Amazon Freight Partner",
  fedex_linehaul: "FedEx Linehaul",
  fedex_pickup_delivery: "FedEx Pickup & Delivery",
  other: "Other",
};

export const LEAD_STAGE_LABELS: Record<LeadStage, string> = {
  raw: "Raw",
  researched: "Researched",
  contacted: "Contacted",
  engaged: "Engaged",
  qualified: "Qualified",
  proposal_sent: "Proposal Sent",
  negotiating: "Negotiating",
  won: "Won",
  lost: "Lost",
  churned: "Churned",
  inactive: "Inactive",
};

/** Ordered for pipeline-style display (company-filters.tsx, future kanban). */
export const LEAD_STAGE_ORDER: LeadStage[] = [
  "raw", "researched", "contacted", "engaged", "qualified",
  "proposal_sent", "negotiating", "won", "lost", "churned", "inactive",
];

export interface CompanyFilters {
  search?: string;
  companyType?: CompanyType;
  leadStage?: LeadStage;
  state?: string;
  isActive?: boolean;
}
