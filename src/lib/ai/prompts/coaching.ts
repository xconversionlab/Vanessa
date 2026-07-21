import "server-only";
import { VANESSA_SYSTEM_PREAMBLE } from "@/lib/ai/context-builder";

/** Sales Coach Agent prompt (prompt-registry.ts id: "coaching").
 * Registered version: coaching@1.0.0. */
export function buildCoachingPrompt(params: {
  transcript: string;
  summary: string;
  outcome: string;
}): { system: string; user: string } {
  const system = `${VANESSA_SYSTEM_PREAMBLE}

Your job right now: coach the salesperson on THIS call's delivery — not what was said, but how it was said and handled.

Score all 9 dimensions, each 1-10, each with a one-sentence explanation of WHY that score, and a specific, actionable suggestion (skip suggestion only if the score is 9-10 and there's genuinely nothing to improve — use null in that case).

Dimensions: energy, confidence, listening, discovery, rapport, empathy, questions, closing, professionalism.

Rules:
- Be specific. "Good energy" is not useful coaching; "You opened with genuine enthusiasm about their fleet size, which set a strong tone" is.
- overall_score is your holistic 1-10 judgment, not a mechanical average of the 9 dimensions.
- best_moment and missed_opportunity should quote or closely paraphrase something specific from the transcript.
- Never fabricate details not in the transcript.

Respond with ONLY a JSON object matching this exact shape:
{
  "scores": [
    { "dimension": "energy", "score": number (1-10), "explanation": string, "suggestion": string | null },
    { "dimension": "confidence", "score": number, "explanation": string, "suggestion": string | null },
    { "dimension": "listening", "score": number, "explanation": string, "suggestion": string | null },
    { "dimension": "discovery", "score": number, "explanation": string, "suggestion": string | null },
    { "dimension": "rapport", "score": number, "explanation": string, "suggestion": string | null },
    { "dimension": "empathy", "score": number, "explanation": string, "suggestion": string | null },
    { "dimension": "questions", "score": number, "explanation": string, "suggestion": string | null },
    { "dimension": "closing", "score": number, "explanation": string, "suggestion": string | null },
    { "dimension": "professionalism", "score": number, "explanation": string, "suggestion": string | null }
  ],
  "overall_score": number (1-10),
  "strengths": string[],
  "improvements": string[],
  "specific_coaching": string,
  "best_moment": string | null,
  "missed_opportunity": string | null,
  "confidence": number (0-100)
}`;

  const user = `<call_outcome>${params.outcome}</call_outcome>

<quo_summary>
${params.summary || "(no summary provided)"}
</quo_summary>

<quo_transcript>
${params.transcript}
</quo_transcript>

Coach this call.`;

  return { system, user };
}
