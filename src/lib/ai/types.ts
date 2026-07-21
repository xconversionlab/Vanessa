/**
 * AI Core types (Module 6). Every type in this file is consumed by
 * the agent framework, not by individual agents directly — agents
 * declare their prompt template, input shape, and output Zod schema,
 * then the framework handles everything else.
 */

/** "anthropic" is retained for historical ai_requests rows written
 * before the Gemini migration (DL-031) — never remove it; the audit
 * trail is append-only and old rows must stay interpretable. */
export type AIProvider = "google" | "anthropic" | "grok";

export type AIRequestStatus =
  | "pending"
  | "success"
  | "validation_error"
  | "api_error"
  | "timeout"
  | "rate_limited";

/** Written to ai_requests table (migration 00017) for every AI call. */
export interface AIAuditRecord {
  agent: string;
  promptVersion: string;
  model: string;
  provider: AIProvider;
  inputHash: string | null;
  outputHash: string | null;
  temperature: number | null;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  estimatedCostUsd: number | null;
  executionMs: number | null;
  status: AIRequestStatus;
  retryCount: number;
  validationOk: boolean | null;
  errorMessage: string | null;
  companyId?: string | null;
  contactId?: string | null;
  interactionId?: string | null;
}

/** The provenance metadata written alongside every AI-inference column
 * group (DL-002, enforced by migration 00015's shape guard). Index
 * signature matches Json's own object-branch shape so this is
 * structurally assignable without a cast (same pattern as
 * ImportRowError in src/types/lead-import.ts). */
export interface AIConfidenceMeta {
  [key: string]: string | number;
  confidence: number;
  prompt_version: string;
  model_version: string;
  generated_at: string;
}

/** Registry entry for a prompt template. Every prompt in the system
 * must be registered here (Development-Guide.md's Module 6 rule:
 * "future modules must never call Claude directly"). */
export interface PromptRegistryEntry {
  id: string;
  version: string;
  agent: string;
  purpose: string;
  expectedInputs: string[];
  expectedOutputs: string[];
  temperature: number;
  maxTokens: number;
  model: string;
}

/** What the agent framework returns to the calling Server Action. */
export interface AIResult<T> {
  data: T | null;
  raw: string;
  audit: AIAuditRecord;
  meta: AIConfidenceMeta | null;
}

/** Configuration for the retry strategy. */
export interface RetryConfig {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

/** Configuration for the rate limiter. */
export interface RateLimitConfig {
  maxConcurrent: number;
}

/** Per-model cost rates (USD per 1M tokens) for cost tracking. */
export interface ModelCostRate {
  inputPer1M: number;
  outputPer1M: number;
}

export const MODEL_COST_RATES: Record<string, ModelCostRate> = {
  // Google list price, verified July 2026 (ai.google.dev/gemini-api/docs/pricing).
  "gemini-2.5-flash": { inputPer1M: 0.3, outputPer1M: 2.5 },
  "gemini-2.5-flash-lite": { inputPer1M: 0.1, outputPer1M: 0.4 },
  // Legacy Anthropic rates, kept so pre-migration ai_requests rows
  // remain interpretable (DL-031). Not used by any live prompt.
  "claude-sonnet-4-6": { inputPer1M: 3.0, outputPer1M: 15.0 },
  "claude-haiku-4-5-20251001": { inputPer1M: 0.8, outputPer1M: 4.0 },
  "claude-opus-4-6": { inputPer1M: 15.0, outputPer1M: 75.0 },
};
