import { describe, expect, it } from "vitest";

import { mockCorrectionService } from "@/services/correction/mock";

describe("mockCorrectionService", () => {
  it("returns stable structured corrections", async () => {
    const result = await mockCorrectionService.correct({
      sessionId: "session-1",
      sourceType: "writing",
      text: "je veux parler français.",
      sentences: ["je veux parler français."],
    });

    expect(result.status).toBe("completed");
    expect(result.mode).toBe("mock");
    expect(result.fallbackUsed).toBe(false);
    expect(result.corrections).toHaveLength(1);
    expect(result.corrections[0]).toMatchObject({
      sessionId: "session-1",
      sourceType: "writing",
      sentenceIndex: 0,
      originalSentence: "je veux parler français.",
    });
    expect(result.corrections[0].correctedSentence.length).toBeGreaterThan(0);
    expect(result.corrections[0].betterExpression.length).toBeGreaterThan(0);
    expect(result.corrections[0].shortExplanation.length).toBeGreaterThan(0);
    expect(result.corrections[0].inlineNotes?.length).toBeGreaterThanOrEqual(0);
    expect(result.corrections[0].usefulExpressions?.length).toBeGreaterThan(0);
  });
});
