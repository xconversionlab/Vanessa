import "server-only";
import { MODEL_COST_RATES } from "./types";

/**
 * Cost estimation (Module 6). Computes the USD cost of a completed AI
 * call from its token counts and model. These are estimates — the
 * definitive cost is on the Google Cloud invoice — but accurate enough
 * for internal visibility and Phase 3 billing prep.
 */
export function estimateCost(
  model: string,
  promptTokens: number | null,
  completionTokens: number | null
): number | null {
  if (promptTokens === null || completionTokens === null) return null;

  const rates = MODEL_COST_RATES[model];
  if (!rates) return null;

  const inputCost = (promptTokens / 1_000_000) * rates.inputPer1M;
  const outputCost = (completionTokens / 1_000_000) * rates.outputPer1M;

  return Math.round((inputCost + outputCost) * 1_000_000) / 1_000_000;
}
