import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@/db/client";
import { PRACTICE_DATABASE_DOCUMENT_ID } from "@/services/storage/practice-database";
import { storageService } from "@/services/storage/storage-service";

async function resetDb() {
  await Promise.all(db.tables.map((table) => table.clear()));
}

describe("storageService", () => {
  beforeEach(async () => {
    await resetDb();
  });

  it("bootstraps default settings", async () => {
    const settings = await storageService.getSettings();

    expect(settings.localWhisperEnabled).toBe(true);
    expect(settings.saveAudioEnabled).toBe(false);
    expect(settings.preferredTranscriptionMode).toBe("trnscrb-bridge");
  });

  it("saves a session with corrections", async () => {
    await storageService.saveSessionWithCorrections(
      {
        id: "session-1",
        type: "writing",
        originalText: "Bonjour.",
        createdAt: "2026-03-21T10:00:00.000Z",
        updatedAt: "2026-03-21T10:00:00.000Z",
      },
      [
        {
          id: "correction-1",
          sourceType: "writing",
          sessionId: "session-1",
          sentenceIndex: 0,
          originalSentence: "Bonjour.",
          correctedSentence: "Bonjour.",
          betterExpression: "Bonjour à tous.",
          shortExplanation: "Greeting phrasing.",
          primaryErrorType: "register",
          errorTypes: ["register"],
          confidence: 0.8,
          diffs: [],
          createdAt: "2026-03-21T10:00:00.000Z",
        },
      ],
    );

    const sessions = await storageService.getRecentSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.correctionCount).toBe(1);
  });

  it("initializes one local database document", async () => {
    const database = await storageService.loadDatabase();

    expect(database).toEqual({
      metadata: {
        created_at: expect.any(String),
        last_backup: null,
        total_sentences: 0,
        total_mistakes: 0,
        version: 8,
      },
      sentences: [],
      mistakes: [],
      review_cards: [],
    });
  });

  it("returns a cleaned snapshot without mutating storage on read", async () => {
    await db.documents.put({
      id: PRACTICE_DATABASE_DOCUMENT_ID,
      data: {
        metadata: {
          created_at: "2026-03-24",
          last_backup: null,
          total_sentences: 1,
          total_mistakes: 1,
          version: 1,
        },
        sentences: [
          {
            id: 1,
            original: "Bonjour",
            corrected: "Bonjour.",
            mistake_ids: [1],
            date: "2026-03-24",
            suggestion: "display-only",
          },
        ],
        mistakes: [
          {
            id: 1,
            type: "article",
            wrong: " Alice,",
            correct: "Alice,.",
            example: "Alice,.",
            count: 1,
            last_seen: "2026-03-24",
          },
        ],
      },
      updated_at: "2026-03-24T00:00:00.000Z",
    });

    const database = await storageService.loadDatabase();
    const stored = await db.documents.get(PRACTICE_DATABASE_DOCUMENT_ID);

    expect(database.metadata.version).toBe(8);
    expect(database.sentences[0]).toEqual({
      id: 1,
      original: "Bonjour",
      corrected: "Bonjour.",
      mistake_ids: [],
      date: "2026-03-24",
      source_type: "writing",
      correction_status: "completed",
      correction_mode: null,
      correction_error: null,
    });
    expect(database.mistakes).toEqual([]);
    expect(database.review_cards).toEqual([]);
    expect(stored?.data).toMatchObject({
      metadata: {
        version: 1,
      },
    });
    expect(stored?.data.sentences[0]).toHaveProperty("suggestion", "display-only");
  });

  it("merges repeated mistakes by wrong + correct", async () => {
    await storageService.addSentence(
      "Je suis intéressé sur ce sujet.",
      "Je suis intéressé par ce sujet.",
      [
        {
          type: "Preposition",
          wrong: "intéressé sur",
          correct: "intéressé par",
          example: "Je suis intéressé par ce sujet.",
        },
      ],
    );

    await storageService.addSentence(
      "Je reste intéressé sur ce point.",
      "Je reste intéressé par ce point.",
      [
        {
          type: "Preposition",
          wrong: "intéressé sur",
          correct: "intéressé par",
          example: "Je reste intéressé par ce point.",
        },
      ],
    );

    const mistakes = await storageService.getAllMistakes();
    const sentences = await storageService.getAllSentences();
    const stats = await storageService.getMistakeCountByCategory();

    expect(mistakes).toHaveLength(1);
    expect(mistakes[0]).toMatchObject({
      type: "Preposition",
      wrong: "intéressé sur",
      correct: "intéressé par",
      normalized_wrong: "intéressé sur",
      normalized_correct: "intéressé par",
      canonical_pattern: "intéressé + par",
      wrong_sentence: "Je suis intéressé sur ce sujet",
      correct_sentence: "Je suis intéressé par ce sujet",
      count: 2,
      last_seen: expect.any(String),
      last_seen_at: expect.any(String),
    });
    const reviewCards = await storageService.getAllReviewCards();
    expect(sentences).toHaveLength(2);
    expect(reviewCards).toHaveLength(2);
    expect(sentences[0]?.mistake_ids).toEqual([mistakes[0]?.id]);
    expect(sentences[1]?.mistake_ids).toEqual([mistakes[0]?.id]);
    expect(stats.Preposition).toBe(2);
  });

  it("exports, imports, and resets the singleton database", async () => {
    await storageService.addSentence(
      "Je suis intéressé sur ce sujet.",
      "Je suis intéressé par ce sujet.",
      [
        {
          type: "Preposition",
          wrong: "intéressé sur",
          correct: "intéressé par",
          example: "Je suis intéressé par ce sujet.",
        },
      ],
    );

    const exported = await storageService.exportDatabase();

    expect(exported.filename).toBe("database.json");
    expect(exported.database.metadata.last_backup).toBeTruthy();
    expect(exported.database.metadata.version).toBe(8);
    expect(exported.database.sentences[0]).toEqual({
      id: 1,
      original: "Je suis intéressé sur ce sujet.",
      corrected: "Je suis intéressé par ce sujet.",
      mistake_ids: [1],
      date: expect.any(String),
      source_type: "writing",
      correction_status: "completed",
      correction_mode: null,
      correction_error: null,
    });
    expect(exported.database.mistakes[0]).toMatchObject({
      normalized_wrong: "intéressé sur",
      normalized_correct: "intéressé par",
      canonical_pattern: "intéressé + par",
      wrong_sentence: "Je suis intéressé sur ce sujet",
      correct_sentence: "Je suis intéressé par ce sujet",
      last_seen_at: expect.any(String),
    });
    expect(exported.database.review_cards[0]).toMatchObject({
      sentence_id: "1",
      mistake_id: "1",
      wrong_text: "intéressé sur",
      correct_text: "intéressé par",
      full_corrected_sentence: "Je suis intéressé par ce sujet.",
      review_total_attempts: 0,
      review_total_correct: 0,
      review_correct_streak: 0,
      last_reviewed_at: null,
      is_mastered: false,
      is_ignored: false,
      ignored_at: null,
    });

    await storageService.resetDatabase();
    expect(await storageService.getTotalSentences()).toBe(0);
    expect(await storageService.getTotalMistakes()).toBe(0);

    await storageService.importDatabase(exported.json);

    expect(await storageService.getTotalSentences()).toBe(1);
    expect(await storageService.getTotalMistakes()).toBe(1);

    const topMistakes = await storageService.getTopMistakes(1);
    expect(topMistakes[0]).toMatchObject({
      wrong: "intéressé sur",
      correct: "intéressé par",
      count: 1,
    });
  });

  it("creates micro correction review cards from sentences and sorts the review pool", async () => {
    await storageService.addSentence(
      "Je suis intéressé sur ce sujet.",
      "Je suis intéressé par ce sujet.",
      [
        {
          type: "Preposition",
          wrong: "intéressé sur",
          correct: "intéressé par",
          example: "Je suis intéressé par ce sujet.",
        },
      ],
      {
        date: "2026-03-20",
      },
    );

    await storageService.addSentence(
      "Je dépend sur mes amis.",
      "Je dépends de mes amis.",
      [
        {
          type: "Preposition",
          wrong: "dépend sur",
          correct: "dépends de",
          example: "Je dépends de mes amis.",
        },
      ],
      {
        date: "2026-03-24",
      },
    );

    await storageService.addSentence(
      "Je dépend sur cette aide.",
      "Je dépends de cette aide.",
      [
        {
          type: "Preposition",
          wrong: "dépend sur",
          correct: "dépends de",
          example: "Je dépends de cette aide.",
        },
      ],
      {
        date: "2026-03-25",
      },
    );

    const initialPool = await storageService.getReviewPool("Preposition");

    expect(initialPool.map((card) => card.wrong_text)).toEqual([
      "dépend sur",
      "dépend sur",
      "intéressé sur",
    ]);
    expect(initialPool[0]).toMatchObject({
      prompt_sentence: "Je dépend sur mes amis.",
      correct_text: "dépends de",
      full_corrected_sentence: "Je dépends de mes amis.",
    });
  });

  it("updates last_seen_at when the same mistake reappears later the same day", async () => {
    await storageService.saveSessionWithCorrections(
      {
        id: "session-a",
        type: "writing",
        originalText: "Je va au travail.",
        createdAt: "2026-03-25T08:00:00.000Z",
        updatedAt: "2026-03-25T08:00:00.000Z",
      },
      [
        {
          id: "correction-a",
          sourceType: "writing",
          sessionId: "session-a",
          sentenceIndex: 0,
          originalSentence: "Je va au travail.",
          correctedSentence: "Je vais au travail.",
          betterExpression: "Je vais au travail.",
          shortExplanation: "Verb form.",
          primaryErrorType: "conjugation",
          errorTypes: ["conjugation"],
          confidence: 0.9,
          diffs: [],
          createdAt: "2026-03-25T08:00:00.000Z",
          inlineNotes: [
            {
              id: "note-a",
              kind: "replace",
              from: "va",
              to: "vais",
              label: "verbe",
            },
          ],
        },
      ],
    );

    await storageService.saveSessionWithCorrections(
      {
        id: "session-b",
        type: "writing",
        originalText: "Je va vite.",
        createdAt: "2026-03-25T18:30:00.000Z",
        updatedAt: "2026-03-25T18:30:00.000Z",
      },
      [
        {
          id: "correction-b",
          sourceType: "writing",
          sessionId: "session-b",
          sentenceIndex: 0,
          originalSentence: "Je va vite.",
          correctedSentence: "Je vais vite.",
          betterExpression: "Je vais vite.",
          shortExplanation: "Verb form.",
          primaryErrorType: "conjugation",
          errorTypes: ["conjugation"],
          confidence: 0.9,
          diffs: [],
          createdAt: "2026-03-25T18:30:00.000Z",
          inlineNotes: [
            {
              id: "note-b",
              kind: "replace",
              from: "va",
              to: "vais",
              label: "verbe",
            },
          ],
        },
      ],
    );

    const mistakes = await storageService.getAllMistakes();

    expect(mistakes).toHaveLength(1);
    expect(mistakes[0]).toMatchObject({
      wrong: "va",
      correct: "vais",
      count: 2,
      last_seen: "2026-03-25",
      last_seen_at: "2026-03-25T18:30:00.000Z",
    });
  });

  it("marks a review card as mastered after three correct reviews", async () => {
    await storageService.addSentence(
      "Je suis intéressé sur ce sujet.",
      "Je suis intéressé par ce sujet.",
      [
        {
          type: "Preposition",
          wrong: "intéressé sur",
          correct: "intéressé par",
          example: "Je suis intéressé par ce sujet.",
        },
      ],
    );

    const initialCard = (await storageService.getReviewPool("Preposition"))[0]!;

    await storageService.recordReviewCardResult(initialCard.id, "correct");
    await storageService.recordReviewCardResult(initialCard.id, "correct");
    await storageService.recordReviewCardResult(initialCard.id, "correct");

    const updatedCards = await storageService.getAllReviewCards();
    const mastered = updatedCards.find((card) => card.id === initialCard.id);

    expect(mastered).toMatchObject({
      review_total_attempts: 3,
      review_total_correct: 3,
      review_correct_streak: 3,
      is_mastered: true,
      last_reviewed_at: expect.any(String),
    });

    const remainingPool = await storageService.getReviewPool("Preposition");
    expect(remainingPool).toHaveLength(0);
  });

  it("resets streak without increasing correct count when review result is wrong", async () => {
    await storageService.addSentence(
      "Je suis intéressé sur ce sujet.",
      "Je suis intéressé par ce sujet.",
      [
        {
          type: "Preposition",
          wrong: "intéressé sur",
          correct: "intéressé par",
          example: "Je suis intéressé par ce sujet.",
        },
      ],
    );

    const reviewCard = (await storageService.getReviewPool("All"))[0]!;

    await storageService.recordReviewCardResult(reviewCard.id, "correct");
    await storageService.recordReviewCardResult(reviewCard.id, "wrong");

    const updated = (await storageService.getAllReviewCards())[0]!;

    expect(updated).toMatchObject({
      review_total_attempts: 2,
      review_total_correct: 1,
      review_correct_streak: 0,
      is_mastered: false,
      last_reviewed_at: expect.any(String),
    });
  });

  it("ignores a review card without deleting the sentence or mistake history", async () => {
    await storageService.addSentence(
      "Il est tres interessant.",
      "Il est très intéressant.",
      [
        {
          type: "Natural Expression",
          wrong: "tres",
          correct: "très",
          example: "Il est très intéressant.",
        },
      ],
      {
        session_id: "session-ignore",
        created_at: "2026-03-26T10:00:00.000Z",
      },
    );

    const reviewCard = (await storageService.getReviewPool("All"))[0]!;

    await storageService.setReviewCardIgnored(reviewCard.id, true);

    expect(await storageService.getReviewPool("All")).toHaveLength(0);

    const sessionItems = await storageService.getSessionReviewItems("session-ignore");
    expect(sessionItems).toEqual([
      expect.objectContaining({
        id: reviewCard.id,
        label: "tres",
        isIgnored: true,
      }),
    ]);

    const mistakeItems = await storageService.getMistakeLibraryItems();
    expect(mistakeItems[0]).toMatchObject({
      wrong: "tres",
      ignored_for_review: true,
    });
  });

  it("returns practice history sorted newest first and filtered by practice type", async () => {
    await storageService.saveSessionWithCorrections(
      {
        id: "history-writing",
        type: "writing",
        originalText: "Je vais au travail.",
        createdAt: "2026-03-27T08:00:00.000Z",
        updatedAt: "2026-03-27T08:00:00.000Z",
      },
      [
        {
          id: "history-writing-correction",
          sourceType: "writing",
          sessionId: "history-writing",
          sentenceIndex: 0,
          originalSentence: "Je vais au travail.",
          correctedSentence: "Je vais au travail.",
          betterExpression: "Je vais au travail.",
          shortExplanation: "Looks good.",
          primaryErrorType: "grammar",
          errorTypes: ["grammar"],
          confidence: 0.97,
          diffs: [],
          createdAt: "2026-03-27T08:00:00.000Z",
        },
      ],
    );

    await storageService.savePendingSessionCorrection(
      {
        id: "history-speaking",
        type: "speaking",
        originalText: "Je parle avec mes amis.",
        transcriptText: "Je parle avec mes amis.",
        createdAt: "2026-03-28T10:00:00.000Z",
        updatedAt: "2026-03-28T10:00:00.000Z",
      },
      ["Je parle avec mes amis."],
      {
        correctionMode: "gemini",
        correctionError: "Gemini temporarily unavailable.",
      },
    );

    const allHistory = await storageService.getPracticeHistory();
    const writingHistory = await storageService.getPracticeHistory("writing");
    const speakingHistory = await storageService.getPracticeHistory("speaking");

    expect(allHistory.map((session) => session.id)).toEqual([
      "history-speaking",
      "history-writing",
    ]);
    expect(allHistory[0]).toMatchObject({
      type: "speaking",
      correctionStatus: "failed",
      canRetry: true,
    });
    expect(writingHistory).toEqual([
      expect.objectContaining({
        id: "history-writing",
        type: "writing",
      }),
    ]);
    expect(speakingHistory).toEqual([
      expect.objectContaining({
        id: "history-speaking",
        type: "speaking",
      }),
    ]);
  });

  it("returns practice history detail for completed and failed sessions", async () => {
    await storageService.saveSessionWithCorrections(
      {
        id: "detail-completed",
        type: "writing",
        originalText: "Je va au bureau.",
        createdAt: "2026-03-29T08:00:00.000Z",
        updatedAt: "2026-03-29T08:00:00.000Z",
      },
      [
        {
          id: "detail-completed-correction",
          sourceType: "writing",
          sessionId: "detail-completed",
          sentenceIndex: 0,
          originalSentence: "Je va au bureau.",
          correctedSentence: "Je vais au bureau.",
          betterExpression: "Je vais au bureau.",
          shortExplanation: "Use the correct verb form.",
          primaryErrorType: "conjugation",
          errorTypes: ["conjugation"],
          confidence: 0.88,
          diffs: [],
          inlineNotes: [
            {
              id: "detail-completed-note",
              kind: "replace",
              from: "va",
              to: "vais",
              label: "verbe",
            },
          ],
          createdAt: "2026-03-29T08:00:00.000Z",
        },
      ],
    );

    await storageService.savePendingSessionCorrection(
      {
        id: "detail-failed",
        type: "speaking",
        originalText: "Je parle avec eux.",
        transcriptText: "Je parle avec eux.",
        createdAt: "2026-03-29T09:00:00.000Z",
        updatedAt: "2026-03-29T09:00:00.000Z",
      },
      ["Je parle avec eux."],
      {
        correctionMode: "gemini",
        correctionError: "Retry later.",
      },
    );

    const completedDetail = await storageService.getPracticeHistoryDetail("detail-completed");
    const failedDetail = await storageService.getPracticeHistoryDetail("detail-failed");

    expect(completedDetail).toMatchObject({
      id: "detail-completed",
      correctionStatus: "completed",
      originalText: "Je va au bureau.",
    });
    expect(completedDetail.corrections).toEqual([
      expect.objectContaining({
        sessionId: "detail-completed",
        originalSentence: "Je va au bureau.",
        correctedSentence: "Je vais au bureau.",
      }),
    ]);

    expect(failedDetail).toMatchObject({
      id: "detail-failed",
      correctionStatus: "failed",
      correctionError: "Retry later.",
    });
    expect(failedDetail.corrections).toEqual([]);
  });
});
