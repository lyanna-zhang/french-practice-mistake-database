import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db/client";
import { createSessionService } from "@/services/session/session-service";
import { storageService } from "@/services/storage/storage-service";

async function resetDb() {
  await Promise.all(db.tables.map((table) => table.clear()));
}

describe("sessionService", () => {
  beforeEach(async () => {
    await resetDb();
  });

  it("runs the writing flow and persists the result", async () => {
    const service = createSessionService({
      correctionService: {
        correct: vi.fn(async ({ sessionId, sourceType, sentences }) => ({
          corrections: sentences.map((sentence, index) => ({
            id: `correction-${index}`,
            sourceType,
            sessionId,
            sentenceIndex: index,
            originalSentence: sentence,
            correctedSentence: sentence,
            betterExpression: `${sentence} mieux`,
            shortExplanation: "explication",
            primaryErrorType: "grammar",
            errorTypes: ["grammar"],
            confidence: 0.8,
            diffs: [],
            createdAt: "2026-03-21T10:00:00.000Z",
          })),
          status: "completed" as const,
          mode: "mock" as const,
          fallbackUsed: false,
        })),
      },
      storageService,
      transcribeAudio: vi.fn(),
    });

    const result = await service.runWritingPractice({
      text: "Bonjour. Je continue.",
    });

    expect(result.corrections).toHaveLength(2);
    const saved = await storageService.getRecentSessions();
    expect(saved).toHaveLength(1);
  });

  it("uses the transcription client for speaking practice", async () => {
    const transcribeAudio = vi.fn(async () => ({
      text: "Bonjour. Je continue.",
      segments: [],
      engine: "mock",
      mode: "mock" as const,
      fallbackUsed: true,
    }));

    const service = createSessionService({
      correctionService: {
        correct: vi.fn(async ({ sessionId, sourceType, sentences }) => ({
          corrections: sentences.map((sentence, index) => ({
            id: `correction-${index}`,
            sourceType,
            sessionId,
            sentenceIndex: index,
            originalSentence: sentence,
            correctedSentence: sentence,
            betterExpression: sentence,
            shortExplanation: "explication",
            primaryErrorType: "grammar",
            errorTypes: ["grammar"],
            confidence: 0.8,
            diffs: [],
            createdAt: "2026-03-21T10:00:00.000Z",
          })),
          status: "completed" as const,
          mode: "mock" as const,
          fallbackUsed: false,
        })),
      },
      storageService,
      transcribeAudio,
    });

    const result = await service.runSpeakingPractice({
      audioBlob: new Blob(["demo"], { type: "audio/webm" }),
      mimeType: "audio/webm",
      settings: {
        id: "settings",
        localWhisperEnabled: true,
        localWhisperEndpoint: "http://127.0.0.1:8178/transcribe",
        saveAudioEnabled: false,
        preferredTranscriptionMode: "trnscrb-bridge",
        preferredCorrectionMode: "mock",
        updatedAt: "2026-03-21T10:00:00.000Z",
      },
    });

    expect(transcribeAudio).toHaveBeenCalledOnce();
    expect(result.corrections).toHaveLength(2);
  });

  it("merges repeated mistake patterns across writing runs", async () => {
    const service = createSessionService({
      correctionService: {
        correct: vi.fn(async ({ sessionId, sourceType, sentences }) => ({
          corrections: sentences.map((sentence, index) => ({
            id: `correction-${sessionId}-${index}`,
            sourceType,
            sessionId,
            sentenceIndex: index,
            originalSentence: sentence,
            correctedSentence: sentence.replace("sur", "par"),
            betterExpression: sentence.replace("sur", "par"),
            shortExplanation: "Use the correct preposition.",
            primaryErrorType: "word-choice",
            errorTypes: ["word-choice"],
            confidence: 0.86,
            diffs: [],
            inlineNotes: [
              {
                id: `note-${index}`,
                kind: "replace",
                from: "intéressé sur",
                to: "intéressé par",
                label: "preposition",
              },
            ],
            createdAt: "2026-03-21T10:00:00.000Z",
          })),
          status: "completed" as const,
          mode: "mock" as const,
          fallbackUsed: false,
        })),
      },
      storageService,
      transcribeAudio: vi.fn(),
    });

    await service.runWritingPractice({ text: "Je suis intéressé sur ce sujet." });
    await service.runWritingPractice({ text: "Je reste intéressé sur ce point." });

    const database = await storageService.loadDatabase();

    expect(database.metadata.total_sentences).toBe(2);
    expect(database.metadata.total_mistakes).toBe(1);
    expect(database.review_cards).toHaveLength(2);
    expect(database.mistakes[0]).toMatchObject({
      wrong: "intéressé sur",
      correct: "intéressé par",
      count: 2,
      type: "Preposition",
    });
  });

  it("saves one sentence with multiple mistake links when a correction contains multiple mistakes", async () => {
    const service = createSessionService({
      correctionService: {
        correct: vi.fn(async ({ sessionId, sourceType, sentences }) => ({
          corrections: sentences.map((sentence, index) => ({
            id: `correction-${index}`,
            sourceType,
            sessionId,
            sentenceIndex: index,
            originalSentence: sentence,
            correctedSentence: "Je vais au cinema par curiosité.",
            betterExpression: "Je vais au cinéma par curiosité.",
            shortExplanation: "Fix the verb and preposition choices.",
            primaryErrorType: "grammar",
            errorTypes: ["grammar", "word-choice"],
            confidence: 0.89,
            diffs: [],
            inlineNotes: [
              {
                id: "note-verb",
                kind: "replace",
                from: "va",
                to: "vais",
                label: "verbe",
              },
              {
                id: "note-prep",
                kind: "replace",
                from: "sur curiosité",
                to: "par curiosité",
                label: "preposition",
              },
            ],
            createdAt: "2026-03-21T10:00:00.000Z",
          })),
          status: "completed" as const,
          mode: "mock" as const,
          fallbackUsed: false,
        })),
      },
      storageService,
      transcribeAudio: vi.fn(),
    });

    await service.runWritingPractice({
      text: "Je va au cinema sur curiosité.",
    });

    const database = await storageService.loadDatabase();

    expect(database.metadata.total_sentences).toBe(1);
    expect(database.metadata.total_mistakes).toBe(2);
    expect(database.sentences[0]?.mistake_ids).toHaveLength(2);
    expect(database.review_cards).toHaveLength(2);
  });

  it("saves a sentence even when there are no mistakes", async () => {
    const service = createSessionService({
      correctionService: {
        correct: vi.fn(async ({ sessionId, sourceType, sentences }) => ({
          corrections: sentences.map((sentence, index) => ({
            id: `correction-${index}`,
            sourceType,
            sessionId,
            sentenceIndex: index,
            originalSentence: sentence,
            correctedSentence: sentence,
            betterExpression: sentence,
            shortExplanation: "No change needed.",
            primaryErrorType: "grammar",
            errorTypes: ["grammar"],
            confidence: 0.97,
            diffs: [],
            inlineNotes: [],
            createdAt: "2026-03-21T10:00:00.000Z",
          })),
          status: "completed" as const,
          mode: "mock" as const,
          fallbackUsed: false,
        })),
      },
      storageService,
      transcribeAudio: vi.fn(),
    });

    await service.runWritingPractice({
      text: "Je suis prêt.",
    });

    const database = await storageService.loadDatabase();

    expect(database.metadata.total_sentences).toBe(1);
    expect(database.metadata.total_mistakes).toBe(0);
    expect(database.sentences[0]).toMatchObject({
      original: "Je suis prêt.",
      corrected: "Je suis prêt.",
      mistake_ids: [],
    });
    expect(database.review_cards).toEqual([]);
  });

  it("stores a failed correction placeholder and replaces it after retry", async () => {
    const correct = vi
      .fn()
      .mockImplementationOnce(async () => ({
        corrections: [],
        status: "failed" as const,
        mode: "gemini" as const,
        fallbackUsed: false,
        error: "This model is currently experiencing high demand.",
      }))
      .mockImplementationOnce(async ({ sessionId, sourceType, sentences }) => ({
        corrections: sentences.map((sentence, index) => ({
          id: `retry-${index}`,
          sourceType,
          sessionId,
          sentenceIndex: index,
          originalSentence: sentence,
          correctedSentence: sentence.replace("sur", "par"),
          betterExpression: sentence.replace("sur", "par"),
          shortExplanation: "Use the correct preposition.",
          primaryErrorType: "word-choice",
          errorTypes: ["word-choice"],
          confidence: 0.88,
          diffs: [],
          inlineNotes: [
            {
              id: `note-${index}`,
              kind: "replace",
              from: "intéressé sur",
              to: "intéressé par",
              label: "preposition",
            },
          ],
          createdAt: "2026-03-25T09:00:00.000Z",
        })),
        status: "completed" as const,
        mode: "gemini" as const,
        fallbackUsed: false,
      }));

    const service = createSessionService({
      correctionService: {
        correct,
      },
      storageService,
      transcribeAudio: vi.fn(),
    });

    const firstRun = await service.runWritingPractice({
      text: "Je suis intéressé sur ce sujet.",
    });

    expect(firstRun.corrections).toEqual([]);
    expect(firstRun.correctionMeta.status).toBe("failed");

    let database = await storageService.loadDatabase();
    expect(database.sentences).toHaveLength(1);
    expect(database.sentences[0]).toMatchObject({
      original: "Je suis intéressé sur ce sujet.",
      corrected: "Je suis intéressé sur ce sujet.",
      mistake_ids: [],
      source_type: "writing",
      correction_status: "failed",
      correction_mode: "gemini",
      correction_error: "This model is currently experiencing high demand.",
    });
    expect(database.review_cards).toEqual([]);

    const retried = await service.retrySessionCorrection(firstRun.session.id);

    expect(retried.correctionMeta.status).toBe("completed");
    database = await storageService.loadDatabase();
    expect(database.sentences).toHaveLength(1);
    expect(database.sentences[0]).toMatchObject({
      original: "Je suis intéressé sur ce sujet.",
      corrected: "Je suis intéressé par ce sujet.",
      correction_status: "completed",
      correction_mode: "gemini",
      correction_error: null,
    });
    expect(database.review_cards).toHaveLength(1);
  });
});
