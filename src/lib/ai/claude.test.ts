import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * Transport-layer wire-contract tests (DL-031, Gemini migration).
 *
 * The provider swap is the one change a green `tsc`/`next build` cannot
 * validate: the code compiles identically whether or not the request
 * body Gemini receives is correct, whether token counts are read from
 * the right fields, or whether a bad API key is retried three times.
 * These tests stub global fetch and assert the actual HTTP contract, so
 * the migration is verified rather than assumed.
 */

const GEMINI_OK = {
  candidates: [
    { content: { parts: [{ text: '{"ok":true}' }], role: "model" }, finishReason: "STOP" },
  ],
  usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 45, totalTokenCount: 165 },
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

let fetchCalls: { url: string; init: RequestInit }[] = [];

function stubFetch(responder: (call: number) => Response) {
  fetchCalls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL | Request, init: RequestInit) => {
      fetchCalls.push({ url: String(url), init });
      return responder(fetchCalls.length);
    })
  );
}

async function loadTransport() {
  vi.resetModules();
  process.env.GEMINI_API_KEY = "test-key-123";
  return import("./claude");
}

const params = {
  model: "gemini-2.5-flash",
  system: "You are Vanessa.",
  userMessage: "Summarize this call.",
  maxTokens: 2048,
  temperature: 0.3,
};

beforeEach(() => {
  fetchCalls = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("callClaude — request contract", () => {
  it("targets the requested Gemini model's generateContent endpoint", async () => {
    stubFetch(() => jsonResponse(GEMINI_OK));
    const { callClaude } = await loadTransport();
    await callClaude(params);

    expect(fetchCalls).toHaveLength(1);
    expect(fetchCalls[0]!.url).toContain("gemini-2.5-flash");
    expect(fetchCalls[0]!.url).toContain("generateContent");
  });

  it("sends the system prompt as systemInstruction, not as a user turn", async () => {
    stubFetch(() => jsonResponse(GEMINI_OK));
    const { callClaude } = await loadTransport();
    await callClaude(params);

    const body = JSON.parse(String(fetchCalls[0]!.init.body));
    // Gemini takes the system prompt on its own field. If this silently
    // regressed into the contents array, every agent's instructions
    // would be indistinguishable from user input — a prompt-injection
    // surface, not just a formatting bug.
    const systemText = JSON.stringify(body.systemInstruction);
    expect(systemText).toContain("You are Vanessa.");
    expect(JSON.stringify(body.contents)).not.toContain("You are Vanessa.");
    expect(JSON.stringify(body.contents)).toContain("Summarize this call.");
  });

  it("maps maxTokens/temperature onto generationConfig", async () => {
    stubFetch(() => jsonResponse(GEMINI_OK));
    const { callClaude } = await loadTransport();
    await callClaude(params);

    const body = JSON.parse(String(fetchCalls[0]!.init.body));
    expect(body.generationConfig.maxOutputTokens).toBe(2048);
    expect(body.generationConfig.temperature).toBe(0.3);
  });

  it("passes an abort signal so the timeout can actually cancel", async () => {
    stubFetch(() => jsonResponse(GEMINI_OK));
    const { callClaude } = await loadTransport();
    await callClaude(params);
    expect(fetchCalls[0]!.init.signal).toBeDefined();
  });
});

describe("callClaude — response parsing", () => {
  it("extracts text and maps Gemini token fields onto the audit shape", async () => {
    stubFetch(() => jsonResponse(GEMINI_OK));
    const { callClaude } = await loadTransport();
    const result = await callClaude(params);

    expect(result.text).toBe('{"ok":true}');
    // promptTokenCount → promptTokens, candidatesTokenCount →
    // completionTokens. Getting these crossed or dropped silently
    // corrupts every cost estimate in ai_requests.
    expect(result.promptTokens).toBe(120);
    expect(result.completionTokens).toBe(45);
    expect(result.stopReason).toBe("STOP");
    expect(result.model).toBe("gemini-2.5-flash");
  });

  it("returns empty text rather than throwing when a response is safety-blocked", async () => {
    // Preserves the pre-migration contract: transport reports, the
    // agent framework decides. A throw here would be recorded as an
    // api_error instead of a validation_error, and would burn retries
    // on a block that recurs deterministically.
    stubFetch(() =>
      jsonResponse({
        candidates: [{ finishReason: "SAFETY", content: { parts: [], role: "model" } }],
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 0, totalTokenCount: 10 },
      })
    );
    const { callClaude } = await loadTransport();
    const result = await callClaude(params);

    expect(result.text).toBe("");
    expect(result.stopReason).toBe("SAFETY");
    expect(result.promptTokens).toBe(10);
  });

  it("reports null token counts when usageMetadata is absent instead of inventing zeros", async () => {
    stubFetch(() =>
      jsonResponse({
        candidates: [{ content: { parts: [{ text: "hi" }], role: "model" }, finishReason: "STOP" }],
      })
    );
    const { callClaude } = await loadTransport();
    const result = await callClaude(params);

    expect(result.promptTokens).toBeNull();
    expect(result.completionTokens).toBeNull();
  });
});

describe("callClaude — retry semantics", () => {
  it("retries a transient 503 and succeeds on a later attempt", async () => {
    stubFetch((n) => (n === 1 ? jsonResponse({ error: { message: "service is unavailable" } }, 503) : jsonResponse(GEMINI_OK)));
    const { callClaude } = await loadTransport();
    const result = await callClaude(params, { maxRetries: 3, baseDelayMs: 1, maxDelayMs: 2 });

    expect(fetchCalls.length).toBeGreaterThan(1);
    expect(result.text).toBe('{"ok":true}');
  });

  it("does NOT retry an invalid API key — it would fail identically every time", async () => {
    stubFetch(() => jsonResponse({ error: { message: "API key not valid. Please pass a valid API key." } }, 400));
    const { callClaude } = await loadTransport();

    await expect(
      callClaude(params, { maxRetries: 3, baseDelayMs: 1, maxDelayMs: 2 })
    ).rejects.toThrow();
    expect(fetchCalls).toHaveLength(1);
  });

  it("gives up after maxRetries on a persistently transient failure", async () => {
    stubFetch(() => jsonResponse({ error: { message: "internal error" } }, 500));
    const { callClaude } = await loadTransport();

    await expect(
      callClaude(params, { maxRetries: 2, baseDelayMs: 1, maxDelayMs: 2 })
    ).rejects.toThrow();
    expect(fetchCalls).toHaveLength(3); // initial attempt + 2 retries
  });
});

describe("streamClaude", () => {
  it("yields incremental text chunks then a final result carrying token usage", async () => {
    const sse =
      `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "Hello " }], role: "model" } }] })}\r\n\r\n` +
      `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: "world" }], role: "model" }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 3, totalTokenCount: 10 } })}\r\n\r\n`;

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } }))
    );

    const { streamClaude } = await loadTransport();

    const chunks: string[] = [];
    let final: { text: string; promptTokens: number | null; completionTokens: number | null; stopReason: string | null } | null = null;

    for await (const event of streamClaude(params)) {
      if (event.type === "text") chunks.push(event.text);
      else final = event.result;
    }

    expect(chunks).toEqual(["Hello ", "world"]);
    expect(final).not.toBeNull();
    expect(final!.text).toBe("Hello world");
    expect(final!.promptTokens).toBe(7);
    expect(final!.completionTokens).toBe(3);
    expect(final!.stopReason).toBe("STOP");
  });
});

describe("configuration", () => {
  it("fails fast with an actionable message when GEMINI_API_KEY is unset", async () => {
    vi.resetModules();
    const saved = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const { callClaude } = await import("./claude");
      await expect(callClaude(params)).rejects.toThrow(/GEMINI_API_KEY is not set/);
    } finally {
      if (saved !== undefined) process.env.GEMINI_API_KEY = saved;
    }
  });
});
