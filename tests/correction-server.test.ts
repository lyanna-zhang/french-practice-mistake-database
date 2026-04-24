import { afterEach, describe, expect, it, vi } from "vitest";

import { correctWithFallback } from "@/services/correction/server";
import { normalizeGeminiCorrections } from "@/services/correction/server/gemini";

const originalApiKey = process.env.GEMINI_API_KEY;

afterEach(() => {
  process.env.GEMINI_API_KEY = originalApiKey;
  vi.restoreAllMocks();
});

describe("correction server", () => {
  it("returns a failed status when Gemini is not configured", async () => {
    delete process.env.GEMINI_API_KEY;

    const result = await correctWithFallback({
      input: {
        sessionId: "session-1",
        sourceType: "writing",
        text: "je veux parler français.",
        sentences: ["je veux parler français."],
      },
      preferredMode: "gemini",
    });

    expect(result.status).toBe("failed");
    expect(result.mode).toBe("gemini");
    expect(result.fallbackUsed).toBe(false);
    expect(result.corrections).toEqual([]);
  });

  it("retries retryable Gemini failures before succeeding", async () => {
    process.env.GEMINI_API_KEY = "test-key";

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({
          error: {
            message: "Temporary overload.",
          },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      corrections: [
                        {
                          originalSentence: "je va au cinema",
                          correctedSentence: "Je vais au cinema.",
                          betterExpression: "Je vais au cinema.",
                          shortExplanation: "Use the correct verb form.",
                          primaryErrorType: "conjugation",
                          errorTypes: ["conjugation"],
                          grammarTag: "verb-tense",
                          confidence: 0.9,
                          inlineNotes: [],
                          usefulExpressions: [],
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
      } as Response);

    vi.stubGlobal("fetch", fetchMock);

    const result = await correctWithFallback({
      input: {
        sessionId: "session-1",
        sourceType: "writing",
        text: "je va au cinema",
        sentences: ["je va au cinema"],
      },
      preferredMode: "gemini",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.status).toBe("completed");
    expect(result.mode).toBe("gemini");
    expect(result.corrections).toHaveLength(1);
  });

  it("does not retry non-retryable Gemini failures", async () => {
    process.env.GEMINI_API_KEY = "test-key";

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        error: {
          message: "Bad request.",
        },
      }),
    } as Response);

    vi.stubGlobal("fetch", fetchMock);

    const result = await correctWithFallback({
      input: {
        sessionId: "session-1",
        sourceType: "writing",
        text: "bonjour",
        sentences: ["bonjour"],
      },
      preferredMode: "gemini",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.status).toBe("failed");
    expect(result.error).toBe("Bad request.");
  });

  it("normalizes Gemini corrections into the app shape", () => {
    const corrections = normalizeGeminiCorrections(
      {
        sessionId: "session-1",
        sourceType: "writing",
        text: "je va au cinema",
        sentences: ["je va au cinema"],
      },
      {
        corrections: [
          {
            originalSentence: "je va au cinema",
            correctedSentence: "Je vais au cinéma.",
            betterExpression: "Je vais souvent au cinéma.",
            shortExplanation: "Use the correct verb form with je.",
            primaryErrorType: "conjugation",
            errorTypes: ["conjugation"],
            grammarTag: "verb-tense",
            confidence: 0.93,
            inlineNotes: [
              {
                kind: "replace",
                from: "va",
                to: "vais",
                label: "verbe",
                detail: "1re personne",
              },
            ],
            usefulExpressions: ["aller au cinéma"],
          },
        ],
      },
    );

    expect(corrections[0]).toMatchObject({
      sourceType: "writing",
      sessionId: "session-1",
      originalSentence: "je va au cinema",
      correctedSentence: "Je vais au cinéma.",
      primaryErrorType: "conjugation",
      inlineNotes: [
        expect.objectContaining({
          label: "verbe",
          from: "va",
          to: "vais",
        }),
      ],
      usefulExpressions: ["aller au cinéma"],
    });
  });

  it("drops typographic-only Gemini edits and notes", () => {
    const corrections = normalizeGeminiCorrections(
      {
        sessionId: "session-1",
        sourceType: "writing",
        text: "J’habite à Paris.",
        sentences: ["J’habite à Paris."],
      },
      {
        corrections: [
          {
            originalSentence: "J’habite à Paris.",
            correctedSentence: "J'habite à Paris.",
            betterExpression: "J'habite à Paris.",
            shortExplanation: "Typographic cleanup only.",
            primaryErrorType: "spelling",
            errorTypes: ["spelling"],
            grammarTag: "spelling",
            confidence: 0.81,
            inlineNotes: [
              {
                kind: "replace",
                from: "J’habite",
                to: "J'habite",
                label: "orthographe",
                detail: "apostrophe",
              },
            ],
            usefulExpressions: [],
          },
        ],
      },
    );

    expect(corrections[0]).toMatchObject({
      originalSentence: "J’habite à Paris.",
      correctedSentence: "J’habite à Paris.",
      inlineNotes: [],
      diffs: [],
    });
  });

  it("keeps substantive Gemini edits while ignoring apostrophe variants around them", () => {
    const corrections = normalizeGeminiCorrections(
      {
        sessionId: "session-1",
        sourceType: "writing",
        text: "J’habite à Paris.",
        sentences: ["J’habite à Paris."],
      },
      {
        corrections: [
          {
            originalSentence: "J’habite à Paris.",
            correctedSentence: "J'habite dans Paris.",
            betterExpression: "J'habite dans Paris.",
            shortExplanation: "Use the right preposition.",
            primaryErrorType: "word-choice",
            errorTypes: ["word-choice"],
            grammarTag: "word-choice",
            confidence: 0.88,
            inlineNotes: [
              {
                kind: "replace",
                from: "à",
                to: "dans",
                label: "mot",
                detail: "preposition",
              },
            ],
            usefulExpressions: [],
          },
        ],
      },
    );

    expect(corrections[0]).toMatchObject({
      originalSentence: "J’habite à Paris.",
      correctedSentence: "J'habite dans Paris.",
      inlineNotes: [
        expect.objectContaining({
          from: "à",
          to: "dans",
        }),
      ],
    });
  });
});
