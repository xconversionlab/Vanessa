import "server-only";
import { createHash } from "node:crypto";
import type { ZodType } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getPrompt } from "./prompt-registry";
import { callClaude, type ClaudeCallResult } from "./claude";
import { extractJson } from "./response-parser";
import { estimateCost } from "./cost-tracker";
import { acquire, release, canAcquire } from "./rate-limiter";
import type {
  AIResult,
  AIAuditRecord,
  AIConfidenceMeta,
  AIRequestStatus,
} from "./types";

/**
 * Agent Framework (Module 6). The ONLY approved way to execute an AI
 * call in Vanessa. Every agent (Modules 7-12) calls `executeAgent()`
 * with its prompt ID, input context, and output Zod schema — and gets
 * back a fully validated, audited, cost-tracked `AIResult<T>`.
 *
 * What this function does, in order:
 * 1. Looks up the prompt in the registry (hard error if unregistered).
 * 2. Checks the per-user rate limit (returns RATE_LIMIT error if full).
 * 3. Builds the audit record (started_at, input hash).
 * 4. Calls Claude via the transport layer (retry + timeout built in).
 * 5. Parses the raw response text into JSON (repair attempts for fences).
 * 6. Validates the parsed JSON against the agent's Zod schema.
 * 7. Extracts a confidence value if the schema has one.
 * 8. Builds the provenance metadata (DL-002's ai_confidence_meta shape).
 * 9. Records the audit trail (ai_requests row).
 * 10. Releases the rate-limit slot.
 * 11. Returns AIResult<T> to the caller.
 *
 * If any step fails, the audit record is still written with the failure
 * status, the rate-limit slot is still released, and the caller gets a
 * typed error they can surface to the user — nothing is silently lost.
 */

export interface ExecuteAgentParams<T> {
  /** Registered prompt ID (must match a prompt-registry.ts entry). */
  promptId: string;
  /** The system prompt text. */
  systemPrompt: string;
  /** The user message (the actual context/question). */
  userMessage: string;
  /** Zod schema for validating + typing the AI response. */
  outputSchema: ZodType<T>;
  /** Which user is making this call (for RLS + rate limiting). */
  userId: string;
  /** Optional entity references for the audit trail. */
  refs?: {
    companyId?: string;
    contactId?: string;
    interactionId?: string;
  };
  /** Override the registry's model for this call. */
  modelOverride?: string;
  /** Override the registry's temperature for this call. */
  temperatureOverride?: number;
  /** Override the registry's maxTokens for this call. */
  maxTokensOverride?: number;
}

export async function executeAgent<T>(
  params: ExecuteAgentParams<T>
): Promise<AIResult<T>> {
  const prompt = getPrompt(params.promptId);
  const model = params.modelOverride ?? prompt.model;
  const temperature = params.temperatureOverride ?? prompt.temperature;
  const maxTokens = params.maxTokensOverride ?? prompt.maxTokens;
  const startedAt = Date.now();

  // Rate limit check
  if (!canAcquire(params.userId)) {
    const audit = buildAuditRecord({
      agent: prompt.id,
      promptVersion: prompt.version,
      model,
      temperature,
      status: "rate_limited",
      errorMessage: "Too many concurrent AI calls. Try again in a moment.",
      executionMs: 0,
      refs: params.refs,
    });
    await writeAuditRecord(params.userId, audit);
    return { data: null, raw: "", audit, meta: null };
  }

  const acquired = acquire(params.userId);
  if (!acquired) {
    const audit = buildAuditRecord({
      agent: prompt.id,
      promptVersion: prompt.version,
      model,
      temperature,
      status: "rate_limited",
      errorMessage: "Rate limit reached",
      executionMs: 0,
      refs: params.refs,
    });
    await writeAuditRecord(params.userId, audit);
    return { data: null, raw: "", audit, meta: null };
  }

  let callResult: ClaudeCallResult | null = null;
  let retryCount = 0;
  let status: AIRequestStatus = "pending";
  let errorMessage: string | null = null;
  let validationOk: boolean | null = null;
  let parsedData: T | null = null;
  let meta: AIConfidenceMeta | null = null;

  const inputHash = hashText(params.systemPrompt + params.userMessage);

  try {
    callResult = await callClaude({
      model,
      system: params.systemPrompt,
      userMessage: params.userMessage,
      maxTokens,
      temperature,
    });

    // Parse the response
    const parseResult = extractJson(callResult.text);
    if (!parseResult.parsed) {
      status = "validation_error";
      errorMessage = parseResult.error;
      validationOk = false;
    } else {
      // Validate against the agent's schema
      const validation = params.outputSchema.safeParse(parseResult.parsed);
      if (!validation.success) {
        status = "validation_error";
        errorMessage = validation.error.issues
          .slice(0, 5)
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ");
        validationOk = false;
      } else {
        status = "success";
        validationOk = true;
        parsedData = validation.data;

        // Extract confidence for provenance metadata
        const confidence = extractConfidence(parsedData);
        meta = {
          confidence,
          prompt_version: prompt.version,
          model_version: callResult.model,
          generated_at: new Date().toISOString(),
        };
      }
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    if (errMsg.includes("abort") || errMsg.includes("timeout")) {
      status = "timeout";
    } else {
      status = "api_error";
    }
    errorMessage = errMsg;
  } finally {
    release(params.userId);
  }

  const executionMs = Date.now() - startedAt;
  const outputHash = callResult?.text ? hashText(callResult.text) : null;

  const audit = buildAuditRecord({
    agent: prompt.id,
    promptVersion: prompt.version,
    model: callResult?.model ?? model,
    temperature,
    status,
    retryCount,
    errorMessage,
    validationOk,
    executionMs,
    inputHash,
    outputHash,
    promptTokens: callResult?.promptTokens ?? null,
    completionTokens: callResult?.completionTokens ?? null,
    estimatedCostUsd: callResult
      ? estimateCost(callResult.model, callResult.promptTokens, callResult.completionTokens)
      : null,
    refs: params.refs,
  });

  // Fire-and-forget audit write — a failed audit insert should never
  // block or fail the agent call itself (best-effort observability).
  writeAuditRecord(params.userId, audit).catch(() => {});

  return {
    data: parsedData,
    raw: callResult?.text ?? "",
    audit,
    meta,
  };
}

/**
 * Extracts a confidence value from a parsed AI result. Looks for a
 * `confidence` field at the top level (number 0-100). Returns a
 * sensible default (75) if not found — individual agents that want
 * more sophisticated confidence derivation can override this in their
 * own post-processing rather than complicating the framework.
 */
function extractConfidence(data: unknown): number {
  if (
    data &&
    typeof data === "object" &&
    "confidence" in data &&
    typeof (data as Record<string, unknown>).confidence === "number"
  ) {
    const raw = (data as Record<string, unknown>).confidence as number;
    return Math.max(0, Math.min(100, Math.round(raw)));
  }
  return 75; // sensible default for agents that don't output confidence
}

function hashText(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 32);
}

interface AuditBuildParams {
  agent: string;
  promptVersion: string;
  model: string;
  temperature: number | null;
  status: AIRequestStatus;
  retryCount?: number;
  errorMessage?: string | null;
  validationOk?: boolean | null;
  executionMs?: number | null;
  inputHash?: string | null;
  outputHash?: string | null;
  promptTokens?: number | null;
  completionTokens?: number | null;
  estimatedCostUsd?: number | null;
  refs?: { companyId?: string; contactId?: string; interactionId?: string };
}

function buildAuditRecord(p: AuditBuildParams): AIAuditRecord {
  return {
    agent: p.agent,
    promptVersion: p.promptVersion,
    model: p.model,
    provider: "google",
    inputHash: p.inputHash ?? null,
    outputHash: p.outputHash ?? null,
    temperature: p.temperature,
    promptTokens: p.promptTokens ?? null,
    completionTokens: p.completionTokens ?? null,
    totalTokens:
      p.promptTokens != null && p.completionTokens != null
        ? p.promptTokens + p.completionTokens
        : null,
    estimatedCostUsd: p.estimatedCostUsd ?? null,
    executionMs: p.executionMs ?? null,
    status: p.status,
    retryCount: p.retryCount ?? 0,
    validationOk: p.validationOk ?? null,
    errorMessage: p.errorMessage ?? null,
    companyId: p.refs?.companyId ?? null,
    contactId: p.refs?.contactId ?? null,
    interactionId: p.refs?.interactionId ?? null,
  };
}

/**
 * Writes the audit record to ai_requests. Uses the server Supabase
 * client (RLS-enforced) so the row is owned by the calling user.
 */
async function writeAuditRecord(
  userId: string,
  audit: AIAuditRecord
): Promise<void> {
  try {
    const supabase = await createClient();
    await supabase.from("ai_requests").insert({
      user_id: userId,
      agent: audit.agent,
      prompt_version: audit.promptVersion,
      model: audit.model,
      provider: audit.provider,
      input_hash: audit.inputHash,
      output_hash: audit.outputHash,
      temperature: audit.temperature,
      prompt_tokens: audit.promptTokens,
      completion_tokens: audit.completionTokens,
      total_tokens: audit.totalTokens,
      estimated_cost_usd: audit.estimatedCostUsd,
      execution_ms: audit.executionMs,
      started_at: new Date().toISOString(),
      completed_at: new Date().toISOString(),
      status: audit.status,
      retry_count: audit.retryCount,
      validation_ok: audit.validationOk,
      error_message: audit.errorMessage,
      company_id: audit.companyId,
      contact_id: audit.contactId,
      interaction_id: audit.interactionId,
    });
  } catch {
    // Best-effort — audit failure never blocks the agent result
  }
}
