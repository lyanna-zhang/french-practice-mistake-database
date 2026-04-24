import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@/db/client";
import { storageService } from "@/services/storage/storage-service";

async function resetDb() {
  await Promise.all(db.tables.map((table) => table.clear()));
}

describe("review storage queries", () => {
  beforeEach(async () => {
    await resetDb();
  });

  it("returns corrections joined with their source session", async () => {
    await storageService.saveSessionWithCorrections(
      {
        id: "session-1",
        type: "speaking",
        originalText: "Bonjour.",
        transcriptText: "Bonjour.",
        createdAt: "2026-03-21T10:00:00.000Z",
        updatedAt: "2026-03-21T10:00:00.000Z",
      },
      [
        {
          id: "correction-1",
          sourceType: "speaking",
          sessionId: "session-1",
          sentenceIndex: 0,
          originalSentence: "Bonjour.",
          correctedSentence: "Bonjour à tous.",
          betterExpression: "Bonjour à tous.",
          shortExplanation: "Greeting phrasing.",
          primaryErrorType: "register",
          errorTypes: ["register"],
          confidence: 0.82,
          diffs: [],
          createdAt: "2026-03-21T10:00:00.000Z",
        },
      ],
    );

    const reviewItems = await storageService.getReviewCorrections();

    expect(reviewItems).toHaveLength(1);
    expect(reviewItems[0]).toMatchObject({
      id: "session-1-1",
      sessionId: "session-1",
      sessionType: "speaking",
      sessionOriginalText: "Bonjour.",
      sessionTranscriptText: "Bonjour.",
    });
  });
});
