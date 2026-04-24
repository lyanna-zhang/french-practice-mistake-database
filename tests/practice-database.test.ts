import { describe, expect, it } from "vitest";

import {
  addOrUpdateMistakeInDatabase,
  buildCanonicalPattern,
  buildPromptSentence,
  createEmptyPracticeDatabase,
  deriveMistakeInputsFromCorrection,
  mapToMistakeCategory,
  normalizeImportedDatabase,
  normalizePatternText,
} from "@/services/storage/practice-database";

describe("practice database cleaning and categorization", () => {
  it("cleans legacy sentence fields and upgrades data to the v8 schema", () => {
    const database = normalizeImportedDatabase({
      metadata: {
        created_at: "2026-03-24",
        version: 1,
      },
      sentences: [
        {
          id: 7,
          original: "Je suis intéressé sur ce sujet.",
          corrected: "Je suis intéressé par ce sujet.",
          mistake_ids: [3],
          date: "2026-03-24",
          better_expression: "display only",
          short_explanation: "display only",
          suggestion: "ignore me",
        },
      ],
      mistakes: [
        {
          id: 3,
          type: "preposition",
          wrong: " intéressé sur ",
          correct: "intéressé par.",
          example: "Je suis intéressé par ce sujet.",
          count: 2,
          last_seen: "2026-03-24",
        },
      ],
    });

    expect(database.metadata.version).toBe(8);
    expect(database.sentences[0]).toEqual({
      id: 1,
      original: "Je suis intéressé sur ce sujet.",
      corrected: "Je suis intéressé par ce sujet.",
      mistake_ids: [1],
      date: "2026-03-24",
      source_type: "writing",
      correction_status: "completed",
      correction_mode: null,
      correction_error: null,
    });
    expect(database.mistakes[0]).toMatchObject({
      id: 1,
      type: "Preposition",
      wrong: "intéressé sur",
      correct: "intéressé par",
      normalized_wrong: "intéressé sur",
      normalized_correct: "intéressé par",
      canonical_pattern: "intéressé + par",
      wrong_sentence: "Je suis intéressé sur ce sujet.",
      correct_sentence: "Je suis intéressé par ce sujet",
      count: 2,
      last_seen: "2026-03-24",
      last_seen_at: "2026-03-24T00:00:00.000Z",
    });
    expect(database.review_cards).toHaveLength(1);
    expect(database.review_cards[0]).toMatchObject({
      sentence_id: "1",
      mistake_id: "1",
      category: "Preposition",
      prompt_sentence: "Je suis intéressé sur ce sujet.",
      wrong_text: "intéressé sur",
      correct_text: "intéressé par",
      full_corrected_sentence: "Je suis intéressé par ce sujet.",
      grammar_note: null,
      review_total_attempts: 0,
      review_total_correct: 0,
      review_correct_streak: 0,
      last_reviewed_at: null,
      is_mastered: false,
      is_ignored: false,
      ignored_at: null,
    });
  });

  it("maps drifted categories back into the six stable categories", () => {
    expect(mapToMistakeCategory("article")).toBe("Gender / Article");
    expect(mapToMistakeCategory("conjugation")).toBe("Verb / Tense");
    expect(mapToMistakeCategory("syntax")).toBe("Structure");
    expect(mapToMistakeCategory("idiomatic expression")).toBe("Natural Expression");
    expect(
      mapToMistakeCategory("something-unknown", {
        wrong: "intéressé sur",
        correct: "intéressé par",
      }),
    ).toBe("Preposition");
  });

  it("normalizes patterns conservatively for merge keys", () => {
    expect(normalizePatternText("  Intéressé  sur. ")).toBe("intéressé sur");
    expect(normalizePatternText("l’heure")).toBe("l'heure");
  });

  it("merges by type + normalized wrong + normalized correct", () => {
    const database = createEmptyPracticeDatabase("2026-03-24");

    addOrUpdateMistakeInDatabase(database, {
      type: "Preposition",
      wrong: "Intéressé sur",
      correct: "intéressé par.",
      example: "Je suis intéressé par ce sujet.",
    });
    addOrUpdateMistakeInDatabase(database, {
      type: "Preposition",
      wrong: " intéressé sur ",
      correct: "intéressé par",
      example: "Je reste intéressé par ce point.",
    });

    expect(database.mistakes).toHaveLength(1);
    expect(database.mistakes[0]).toMatchObject({
      count: 2,
      normalized_wrong: "intéressé sur",
      normalized_correct: "intéressé par",
      correct_sentence: "Je suis intéressé par ce sujet",
    });
  });

  it("backfills last_seen_at from linked review card timestamps for legacy mistakes", () => {
    const database = normalizeImportedDatabase({
      metadata: {
        created_at: "2026-03-24",
        version: 7,
      },
      sentences: [
        {
          id: 1,
          original: "Je va au travail.",
          corrected: "Je vais au travail.",
          mistake_ids: [1],
          date: "2026-03-25",
          created_at: "2026-03-25T18:30:00.000Z",
        },
      ],
      mistakes: [
        {
          id: 1,
          type: "conjugation",
          wrong: "va",
          correct: "vais",
          count: 1,
          last_seen: "2026-03-25",
        },
      ],
      review_cards: [
        {
          id: "review-card:1:1",
          sentence_id: "1",
          mistake_id: "1",
          category: "Verb / Tense",
          prompt_sentence: "Je va au travail.",
          wrong_text: "va",
          correct_text: "vais",
          full_corrected_sentence: "Je vais au travail.",
          grammar_note: null,
          review_total_attempts: 0,
          review_total_correct: 0,
          review_correct_streak: 0,
          last_reviewed_at: null,
          is_mastered: false,
          is_ignored: false,
          ignored_at: null,
          created_at: "2026-03-25T18:30:00.000Z",
          updated_at: "2026-03-25T18:30:00.000Z",
        },
      ],
    });

    expect(database.mistakes[0]).toMatchObject({
      last_seen: "2026-03-25",
      last_seen_at: "2026-03-25T18:30:00.000Z",
    });
  });

  it("does not merge different categories even if normalized text matches", () => {
    const database = createEmptyPracticeDatabase("2026-03-24");

    addOrUpdateMistakeInDatabase(database, {
      type: "Preposition",
      wrong: "intéressé sur",
      correct: "intéressé par",
      example: "Je suis intéressé par ce sujet.",
    });
    addOrUpdateMistakeInDatabase(database, {
      type: "Collocation",
      wrong: "intéressé sur",
      correct: "intéressé par",
      example: "Je suis intéressé par ce sujet.",
    });

    expect(database.mistakes).toHaveLength(2);
  });

  it("filters punctuation-only and formatting-only noise", () => {
    const database = createEmptyPracticeDatabase("2026-03-24");

    const first = addOrUpdateMistakeInDatabase(database, {
      type: "Structure",
      wrong: "Alice,",
      correct: "Alice,.",
      example: "Alice,.",
    });
    const second = addOrUpdateMistakeInDatabase(database, {
      type: "Structure",
      wrong: "jours",
      correct: "jours.",
      example: "jours.",
    });

    expect(first).toBeNull();
    expect(second).toBeNull();
    expect(database.mistakes).toHaveLength(0);
  });

  it("generates canonical pattern only for short stable patterns", () => {
    expect(buildCanonicalPattern("intéressé sur", "intéressé par")).toBe(
      "intéressé + par",
    );
    expect(
      buildCanonicalPattern(
        "sur mon séjour de titre",
        "concernant mon titre de séjour",
      ),
    ).toBeNull();
  });

  it("builds prompt_sentence from the corrected sentence by swapping back the wrong text", () => {
    expect(
      buildPromptSentence(
        "J'ai peur que mon français ne soit pas assez bon pour communiquer.",
        "n'est pas bien",
        "ne soit pas assez bon",
      ),
    ).toBe("J'ai peur que mon français n'est pas bien pour communiquer.");
  });

  it("does not turn pure better-expression suggestions into mistakes", () => {
    const mistakes = deriveMistakeInputsFromCorrection({
      id: "correction-1",
      sourceType: "writing",
      sessionId: "session-1",
      sentenceIndex: 0,
      originalSentence: "Je suis prêt.",
      correctedSentence: "Je suis prêt.",
      betterExpression: "Je suis fin prêt.",
      shortExplanation: "More natural, not an error.",
      primaryErrorType: "register",
      errorTypes: ["register"],
      confidence: 0.84,
      diffs: [],
      createdAt: "2026-03-24T10:00:00.000Z",
    });

    expect(mistakes).toEqual([]);
  });

  it("merges consecutive inline notes with the same label into one reviewable mistake", () => {
    const mistakes = deriveMistakeInputsFromCorrection({
      id: "correction-merge-1",
      sourceType: "writing",
      sessionId: "session-merge-1",
      sentenceIndex: 0,
      originalSentence: "Les activités est gratuite.",
      correctedSentence: "Les activités sont gratuites.",
      betterExpression: "Les activités sont gratuites.",
      shortExplanation: "Agreement issue.",
      primaryErrorType: "agreement",
      errorTypes: ["agreement"],
      confidence: 0.92,
      diffs: [],
      inlineNotes: [
        {
          id: "note-1",
          kind: "replace",
          from: "est",
          to: "sont",
          label: "accord",
        },
        {
          id: "note-2",
          kind: "replace",
          from: "gratuite",
          to: "gratuites",
          label: "accord",
        },
      ],
      createdAt: "2026-03-26T10:00:00.000Z",
    });

    expect(mistakes).toHaveLength(1);
    expect(mistakes[0]).toMatchObject({
      wrong: "est gratuite",
      correct: "sont gratuites",
    });
  });

  it("also merges adjacent fallback diff segments into one mistake unit", () => {
    const mistakes = deriveMistakeInputsFromCorrection({
      id: "correction-merge-2",
      sourceType: "writing",
      sessionId: "session-merge-2",
      sentenceIndex: 0,
      originalSentence: "Les activités est gratuite.",
      correctedSentence: "Les activités sont gratuites.",
      betterExpression: "Les activités sont gratuites.",
      shortExplanation: "Agreement issue.",
      primaryErrorType: "agreement",
      errorTypes: ["agreement"],
      confidence: 0.92,
      diffs: [],
      inlineNotes: [],
      createdAt: "2026-03-26T10:00:00.000Z",
    });

    expect(mistakes).toHaveLength(1);
    expect(mistakes[0]).toMatchObject({
      wrong: "est gratuite.",
      correct: "sont gratuites.",
    });
  });

  it("does not extract a whole-sentence rewrite as one mistake pattern", () => {
    const mistakes = deriveMistakeInputsFromCorrection({
      id: "correction-1",
      sourceType: "writing",
      sessionId: "session-1",
      sentenceIndex: 0,
      originalSentence: "Sur mon séjour de titre je ne comprends pas la situation actuelle.",
      correctedSentence:
        "Concernant mon titre de séjour, je ne comprends pas bien la situation actuelle.",
      betterExpression:
        "Concernant mon titre de séjour, je ne comprends pas bien la situation actuelle.",
      shortExplanation: "Large rewrite.",
      primaryErrorType: "grammar",
      errorTypes: ["grammar"],
      confidence: 0.8,
      diffs: [],
      createdAt: "2026-03-24T10:00:00.000Z",
    });

    expect(mistakes).toEqual([]);
  });

  it("does not extract apostrophe-only differences as mistakes", () => {
    const mistakes = deriveMistakeInputsFromCorrection({
      id: "correction-1",
      sourceType: "writing",
      sessionId: "session-1",
      sentenceIndex: 0,
      originalSentence: "J’habite à Paris.",
      correctedSentence: "J'habite à Paris.",
      betterExpression: "J'habite à Paris.",
      shortExplanation: "Typographic variant only.",
      primaryErrorType: "spelling",
      errorTypes: ["spelling"],
      confidence: 0.95,
      diffs: [],
      inlineNotes: [
        {
          id: "note-1",
          kind: "replace",
          from: "J’habite",
          to: "J'habite",
          label: "orthographe",
        },
      ],
      createdAt: "2026-03-26T10:00:00.000Z",
    });

    expect(mistakes).toEqual([]);
  });
});
