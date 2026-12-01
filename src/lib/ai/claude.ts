import "server-only";
import { GoogleGenAI } from "@google/genai";
import type { RetryConfig } from "./types";

/**
 * Gemini API client (Module 6; provider migrated from Anthropic to
 * Google, DL-031; moved to Google's current official SDK
 * `@google/genai`, DL-032). The ONLY place in the codebase that
 * directly imports or instantiates a model-provider SDK — every agent
 * goes through the agent framework (src/lib/ai/agent.ts), which uses
 * this client internally. Direct use of this file by anything outside
 * src/lib/ai/ is a code-review rejection.
 *
 * The exported surface (ClaudeCallParams, ClaudeCallResult,
 * callClaude, streamClaude) is deliberately UNCHANGED across both
 * provider migrations so no caller has ever had to be touched. The
 * names are historical; the transport underneath is Gemini.
 *
 * `import "server-only"` makes any accidental import from a Client
 * Component a build-time error (Section 17.9).
 */

let clientInstance: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (!clientInstance) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error(
        "GEMINI_API_KEY is not set. Add it to your Vercel environment variables."
      );
    }
    clientInstance = new GoogleGenAI({ apiKey });
  }
  return clientInstance;
}

export interface ClaudeCallParams {
  model: string;
  system: string;
  userMessage: string;
  maxTokens: number;
  temperature: number;
  timeoutMs?: number;
}

export interface ClaudeCallResult {
  text: string;
  model: string;
  promptTokens: number | null;
  completionTokens: number | null;
  stopReason: string | null;
}

const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_SYSTEM_CHARS = 50_000;
const MAX_USER_MESSAGE_CHARS = 200_000;
const DEFAULT_RETRY: RetryConfig = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 8000,
};

function validatePayloadBounds(params: ClaudeCallParams) {
  if (params.system.length > MAX_SYSTEM_CHARS) {
    throw new Error(`AI system prompt exceeds maximum allowed length (${MAX_SYSTEM_CHARS} characters).`);
  }
  if (params.userMessage.length > MAX_USER_MESSAGE_CHARS) {
    throw new Error(`AI input exceeds maximum allowed length (${MAX_USER_MESSAGE_CHARS} characters).`);
  }
}

/** Builds the request config shared by both call paths. In
 * `@google/genai` the system prompt, sampling parameters, abort signal
 * and HTTP timeout all live on a single `config` object passed per
 * request — unlike the legacy SDK, where the system prompt and
 * generation settings were bound to a long-lived model handle. */
function buildConfig(params: ClaudeCallParams, signal: AbortSignal) {
  return {
    systemInstruction: params.system,
    maxOutputTokens: params.maxTokens,
    temperature: params.temperature,
    abortSignal: signal,
    httpOptions: { timeout: params.timeoutMs ?? DEFAULT_TIMEOUT_MS },
  };
}

/**
 * Makes a single Gemini API call with retry and timeout. Returns the
 * full response text and token usage. Does NOT parse or validate the
 * response — that's the agent framework's job (separation of concerns:
 * this layer handles transport; the framework handles semantics).
 */
export async function callClaude(
  params: ClaudeCallParams,
  retryConfig: RetryConfig = DEFAULT_RETRY
): Promise<ClaudeCallResult> {
  const ai = getClient();
  validatePayloadBounds(params);
  const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retryConfig.maxRetries; attempt++) {
    if (attempt > 0) {
      const delay = Math.min(
        retryConfig.baseDelayMs * Math.pow(2, attempt - 1),
        retryConfig.maxDelayMs
      );
      await sleep(delay);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await ai.models.generateContent({
        model: params.model,
        contents: params.userMessage,
        config: buildConfig(params, controller.signal),
      });

      const candidate = response.candidates?.[0];

      return {
        // `.text` is a getter returning `string | undefined` — it
        // yields undefined for a safety-blocked or empty candidate
        // rather than throwing (the legacy SDK's text() threw, which
        // needed a guard here). Coalescing to "" preserves the
        // original contract: transport reports, the agent framework
        // classifies it as a validation_error.
        text: response.text ?? "",
        // Gemini does not echo the served model back on the response,
        // so the requested model is authoritative here — keeps the
        // audit trail's model column populated.
        model: params.model,
        promptTokens: response.usageMetadata?.promptTokenCount ?? null,
        completionTokens: response.usageMetadata?.candidatesTokenCount ?? null,
        stopReason: candidate?.finishReason ?? response.promptFeedback?.blockReason ?? null,
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));

      // Don't retry on non-transient errors
      if (isNonRetryable(lastError)) {
        throw lastError;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new Error("AI call failed after retries");
}

/**
 * Streaming Gemini call for latency-sensitive agents (Pre-Call Brief).
 * Yields text chunks as they arrive, then a final result carrying
 * token usage.
 *
 * `@google/genai` returns a single async generator rather than the
 * legacy SDK's `{ stream, response }` pair — there is no separate
 * aggregated-response promise to read usage from. Usage, finish
 * reason and block reason are therefore captured from whichever chunk
 * carries them (in practice the last), rather than assumed to be on a
 * specific chunk.
 */
export async function* streamClaude(
  params: ClaudeCallParams
): AsyncGenerator<
  | { type: "text"; text: string }
  | { type: "done"; result: ClaudeCallResult }
> {
  const ai = getClient();
  validatePayloadBounds(params);
  const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const stream = await ai.models.generateContentStream({
      model: params.model,
      contents: params.userMessage,
      config: buildConfig(params, controller.signal),
    });

    let fullText = "";
    let promptTokens: number | null = null;
    let completionTokens: number | null = null;
    let stopReason: string | null = null;

    for await (const chunk of stream) {
      const chunkText = chunk.text ?? "";
      if (chunkText) {
        fullText += chunkText;
        yield { type: "text", text: chunkText };
      }

      if (chunk.usageMetadata) {
        promptTokens = chunk.usageMetadata.promptTokenCount ?? promptTokens;
        completionTokens = chunk.usageMetadata.candidatesTokenCount ?? completionTokens;
      }

      const finishReason = chunk.candidates?.[0]?.finishReason;
      if (finishReason) stopReason = finishReason;
      const blockReason = chunk.promptFeedback?.blockReason;
      if (blockReason && !stopReason) stopReason = blockReason;
    }

    yield {
      type: "done",
      result: {
        text: fullText,
        model: params.model,
        promptTokens,
        completionTokens,
        stopReason,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Errors that will recur identically on retry. Gemini surfaces these
 * as gRPC-style status names in the message text (UNAUTHENTICATED,
 * PERMISSION_DENIED, INVALID_ARGUMENT, NOT_FOUND) rather than
 * Anthropic's prose, so both vocabularies are matched — retrying an
 * invalid API key three times only delays the inevitable failure.
 * Deliberately NOT listed: RESOURCE_EXHAUSTED (429) and UNAVAILABLE
 * (503), which are exactly the transient cases retry exists for. */
function isNonRetryable(err: Error): boolean {
  const msg = err.message.toLowerCase();
  return (
    msg.includes("authentication") ||
    msg.includes("unauthenticated") ||
    msg.includes("api key not valid") ||
    msg.includes("api_key_invalid") ||
    msg.includes("invalid api key") ||
    msg.includes("permission") ||
    msg.includes("not found") ||
    msg.includes("invalid_argument") ||
    msg.includes("content_policy")
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
