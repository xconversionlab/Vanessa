/**
 * AI Core barrel export (Module 6). This is the public API of the AI
 * infrastructure layer. Future modules import from here, never from the
 * internal files directly (agent.ts, claude.ts, response-parser.ts are
 * implementation details behind this boundary).
 *
 * Usage in a future agent module:
 *
 *   import { executeAgent, getPromptVersion, buildCompanyContext, VANESSA_SYSTEM_PREAMBLE } from "@/lib/ai";
 */

// Framework
export { executeAgent, type ExecuteAgentParams } from "./agent";

// Prompt registry
export {
  registerPrompt,
  getPrompt,
  getPromptVersion,
  getAllPrompts,
} from "./prompt-registry";

// Context builders
export {
  buildCompanyContext,
  buildContactContext,
  buildInteractionContext,
  buildInteractionsContext,
  VANESSA_SYSTEM_PREAMBLE,
} from "./context-builder";

// Streaming (opt-in, for latency-sensitive agents like Pre-Call Brief)
export { streamClaude, type ClaudeCallParams } from "./claude";

// Types (for agent-level code that needs them)
export type {
  AIResult,
  AIAuditRecord,
  AIConfidenceMeta,
  PromptRegistryEntry,
} from "./types";

// Rate limiter (exposed for the dashboard's "active AI calls" count)
export { getActiveCount } from "./rate-limiter";
