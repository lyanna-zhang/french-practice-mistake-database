import { db } from "@/db/client";
import { SETTINGS_RECORD_ID, createDefaultSettings } from "@/lib/default-settings";
import {
  PRACTICE_DATABASE_DOCUMENT_ID,
  addOrUpdateMistakeInDatabase,
  addSentenceToDatabase,
  createEmptyPracticeDatabase,
  deriveMistakeInputsFromCorrection,
  normalizeImportedDatabase,
  toDatabaseDate,
} from "@/services/storage/practice-database";
import type {
  AddSentenceOptions,
  ExportDatabaseResult,
  MistakeLibraryItem,
  MistakeCategory,
  MistakeInput,
  MistakeRecord,
  PracticeDatabase,
  ReviewCardRecord,
  ReviewCategoryFilter,
  SentenceRecord,
} from "@/types/database";
import type {
  AppSettings,
  CorrectionMode,
  CorrectionStatus,
  ErrorType,
  HistorySessionDetail,
  HistorySessionSummary,
  InlineCorrectionNote,
  PracticeSession,
  PracticeType,
  PracticeReviewItem,
  ReviewCorrectionItem,
  SentenceCorrection,
  SessionSummary,
} from "@/types/practice";

type ImportSource = Blob | PracticeDatabase | string;
type SessionRetryInput = {
  session: PracticeSession;
  sentences: string[];
  correctionMode: CorrectionMode | null;
};

function cloneDatabase(database: PracticeDatabase) {
  return JSON.parse(JSON.stringify(database)) as PracticeDatabase;
}

function sentenceTimestamp(sentence: SentenceRecord) {
  return sentence.created_at ?? `${sentence.date}T00:00:00.000Z`;
}

function linkedMistakes(sentence: SentenceRecord, mistakes: MistakeRecord[]) {
  return sentence.mistake_ids
    .map((mistakeId) => mistakes.find((mistake) => mistake.id === mistakeId))
    .filter((mistake): mistake is MistakeRecord => Boolean(mistake));
}

function reviewableSentence(sentence: SentenceRecord) {
  return sentence.correction_status === "completed" && sentence.mistake_ids.length > 0;
}

function sortSessionSentences(sentences: SentenceRecord[]) {
  return [...sentences].sort((left, right) => {
    const byTimestamp = sentenceTimestamp(left).localeCompare(sentenceTimestamp(right));
    return byTimestamp !== 0 ? byTimestamp : left.id - right.id;
  });
}

function sessionTypeFromSentence(sentence: SentenceRecord | undefined): PracticeType {
  return sentence?.source_type === "speaking" ? "speaking" : "writing";
}

function sessionStatusFromSentences(sentences: SentenceRecord[]): CorrectionStatus {
  return sentences.some((sentence) => sentence.correction_status === "failed")
    ? "failed"
    : "completed";
}

function sessionModeFromSentences(sentences: SentenceRecord[]): CorrectionMode | null {
  return sentences[0]?.correction_mode ?? null;
}

function sessionErrorFromSentences(sentences: SentenceRecord[]) {
  return sentences.find((sentence) => sentence.correction_error)?.correction_error ?? undefined;
}

function joinSessionText(sentences: SentenceRecord[]) {
  return sentences.map((sentence) => sentence.original).join(" ");
}

function removeSessionSentences(database: PracticeDatabase, sessionId: string) {
  const sentenceIds = new Set(
    database.sentences
      .filter((sentence) => sentence.session_id === sessionId)
      .map((sentence) => sentence.id),
  );

  if (sentenceIds.size === 0) {
    return;
  }

  database.sentences = database.sentences.filter((sentence) => !sentenceIds.has(sentence.id));
  database.review_cards = database.review_cards.filter(
    (card) => !sentenceIds.has(Number(card.sentence_id)),
  );
  database.metadata.total_sentences = database.sentences.length;
}

function linkedMistakeForReviewCard(
  card: ReviewCardRecord,
  mistakes: MistakeRecord[],
) {
  return mistakes.find((mistake) => String(mistake.id) === card.mistake_id) ?? null;
}

function reviewItemLabel(reviewCard: ReviewCardRecord) {
  const wrongText = reviewCard.wrong_text.trim();
  return wrongText || reviewCard.category;
}

function compareReviewPriority(
  left: ReviewCardRecord,
  right: ReviewCardRecord,
  mistakes: MistakeRecord[],
) {
  if (left.review_correct_streak !== right.review_correct_streak) {
    return left.review_correct_streak - right.review_correct_streak;
  }

  const leftMistake = linkedMistakeForReviewCard(left, mistakes);
  const rightMistake = linkedMistakeForReviewCard(right, mistakes);
  const leftCount = leftMistake?.count ?? 0;
  const rightCount = rightMistake?.count ?? 0;

  if (leftCount !== rightCount) {
    return rightCount - leftCount;
  }

  const leftLastSeen = leftMistake?.last_seen ?? "";
  const rightLastSeen = rightMistake?.last_seen ?? "";

  if (leftLastSeen !== rightLastSeen) {
    return rightLastSeen.localeCompare(leftLastSeen);
  }

  return left.id.localeCompare(right.id);
}

function mapMistakeCategoryToErrorType(category: MistakeCategory | undefined): ErrorType {
  switch (category) {
    case "Gender / Article":
      return "articles";
    case "Verb / Tense":
      return "conjugation";
    case "Collocation":
    case "Preposition":
      return "word-choice";
    case "Natural Expression":
      return "register";
    case "Structure":
    default:
      return "grammar";
  }
}

function labelForCategory(category: MistakeCategory) {
  switch (category) {
    case "Preposition":
      return "preposition";
    case "Collocation":
      return "collocation";
    case "Gender / Article":
      return "article";
    case "Verb / Tense":
      return "verbe";
    case "Natural Expression":
      return "expression";
    case "Structure":
    default:
      return "structure";
  }
}

function buildInlineNotes(mistakes: MistakeRecord[]) {
  if (mistakes.length === 0) {
    return undefined;
  }

  return mistakes.map((mistake, index) => {
    const hasWrong = Boolean(mistake.wrong);
    const hasCorrect = Boolean(mistake.correct);

    const kind: InlineCorrectionNote["kind"] =
      hasWrong && hasCorrect
        ? "replace"
        : hasCorrect
          ? "insert"
          : "delete";

    return {
      id: `mistake-note-${mistake.id}-${index}`,
      kind,
      from: mistake.wrong || undefined,
      to: mistake.correct || undefined,
      label: labelForCategory(mistake.type),
    } satisfies InlineCorrectionNote;
  });
}

function toSentenceCorrection(
  sentence: SentenceRecord,
  mistakes: MistakeRecord[],
  sentenceIndex = 0,
): SentenceCorrection {
  const linked = linkedMistakes(sentence, mistakes);
  const primaryCategory = linked[0]?.type;
  const primaryErrorType = mapMistakeCategoryToErrorType(primaryCategory);

  return {
    id: `${sentence.session_id ?? "sentence"}-${sentence.id}`,
    sourceType: sentence.source_type,
    sessionId: sentence.session_id ?? `sentence-${sentence.id}`,
    sentenceIndex,
    originalSentence: sentence.original,
    correctedSentence: sentence.corrected,
    betterExpression: sentence.corrected,
    shortExplanation:
      linked[0]
        ? `${linked[0].wrong || linked[0].wrong_sentence || linked[0].correct_sentence} -> ${linked[0].correct || linked[0].correct_sentence}`
        : "Saved practice sentence.",
    primaryErrorType,
    errorTypes: [primaryErrorType],
    confidence: linked.length > 0 ? 0.9 : 1,
    diffs:
      sentence.original === sentence.corrected
        ? []
        : [
            {
              type: "replace" as const,
              from: sentence.original,
              to: sentence.corrected,
            },
          ],
    inlineNotes: buildInlineNotes(linked),
    usefulExpressions: undefined,
    createdAt: sentenceTimestamp(sentence),
  };
}

function toReviewCorrectionItem(
  sentence: SentenceRecord,
  mistakes: MistakeRecord[],
): ReviewCorrectionItem {
  const correction = toSentenceCorrection(sentence, mistakes, 0);

  return {
    ...correction,
    sessionType: sentence.source_type,
    sessionCreatedAt: sentenceTimestamp(sentence),
    sessionOriginalText: sentence.original,
    sessionTranscriptText: sentence.source_type === "speaking" ? sentence.original : undefined,
  };
}

function toSessionSummary(sessionId: string, sentences: SentenceRecord[]): SessionSummary {
  const sorted = sortSessionSentences(sentences);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const type = sessionTypeFromSentence(first);
  const originalText = joinSessionText(sorted);
  const correctionStatus = sessionStatusFromSentences(sorted);
  const correctionMode = sessionModeFromSentences(sorted);

  return {
    id: sessionId,
    type,
    originalText,
    transcriptText: type === "speaking" ? originalText : undefined,
    createdAt: first ? sentenceTimestamp(first) : new Date().toISOString(),
    updatedAt: last ? sentenceTimestamp(last) : new Date().toISOString(),
    correctionCount: sorted.length,
    correctionStatus,
    correctionError: sessionErrorFromSentences(sorted),
    canRetry: correctionStatus === "failed" && correctionMode !== "mock",
  };
}

function toRetryInput(sessionId: string, sentences: SentenceRecord[]): SessionRetryInput {
  const sorted = sortSessionSentences(sentences);
  const type = sessionTypeFromSentence(sorted[0]);
  const originalText = joinSessionText(sorted);
  const createdAt = sorted[0] ? sentenceTimestamp(sorted[0]) : new Date().toISOString();

  return {
    session: {
      id: sessionId,
      type,
      originalText,
      transcriptText: type === "speaking" ? originalText : undefined,
      createdAt,
      updatedAt: createdAt,
    },
    sentences: sorted.map((sentence) => sentence.original),
    correctionMode: sessionModeFromSentences(sorted),
  };
}

async function ensureDatabase(options: { persistCleaned?: boolean } = {}) {
  const { persistCleaned = true } = options;
  const existing = await db.documents.get(PRACTICE_DATABASE_DOCUMENT_ID);

  if (!existing) {
    const emptyDatabase = createEmptyPracticeDatabase();

    if (persistCleaned) {
      await db.documents.put({
        id: PRACTICE_DATABASE_DOCUMENT_ID,
        data: emptyDatabase,
        updated_at: new Date().toISOString(),
      });
    }

    return emptyDatabase;
  }

  const cleaned = normalizeImportedDatabase(existing.data);

  if (persistCleaned && JSON.stringify(cleaned) !== JSON.stringify(existing.data)) {
    await db.documents.put({
      id: PRACTICE_DATABASE_DOCUMENT_ID,
      data: cleaned,
      updated_at: new Date().toISOString(),
    });
  }

  return cleaned;
}

async function triggerJsonDownload(filename: string, json: string) {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return;
  }

  if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) {
    return;
  }

  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function parseImportSource(source: ImportSource) {
  if (typeof source === "string") {
    return JSON.parse(source) as unknown;
  }

  if (typeof Blob !== "undefined" && source instanceof Blob) {
    const text = await source.text();
    return JSON.parse(text) as unknown;
  }

  return source;
}

function collectSessionCount(sentences: SentenceRecord[]) {
  return new Set(
    sentences.map((sentence) => sentence.session_id ?? `sentence-${sentence.id}`),
  ).size;
}

function groupSentencesBySession(sentences: SentenceRecord[]) {
  const groupedSessions = new Map<string, SentenceRecord[]>();

  for (const sentence of sentences) {
    const sessionId = sentence.session_id ?? `sentence-${sentence.id}`;
    const existing = groupedSessions.get(sessionId) ?? [];
    existing.push(sentence);
    groupedSessions.set(sessionId, existing);
  }

  return groupedSessions;
}

function persistCompletedSessionCorrections(
  database: PracticeDatabase,
  session: PracticeSession,
  corrections: SentenceCorrection[],
  options: {
    correctionMode?: CorrectionMode | null;
    createdAtOverride?: string;
  } = {},
) {
  const sortedCorrections = [...corrections].sort(
    (left, right) => left.sentenceIndex - right.sentenceIndex,
  );
  const createdAt = options.createdAtOverride ?? session.createdAt;

  for (const correction of sortedCorrections) {
    const persistedCorrection = {
      ...correction,
      createdAt,
    };

    addSentenceToDatabase(
      database,
      persistedCorrection.originalSentence,
      persistedCorrection.correctedSentence,
      deriveMistakeInputsFromCorrection(persistedCorrection),
      {
        date: createdAt,
        created_at: createdAt,
        session_id: session.id,
        source_type: persistedCorrection.sourceType,
        correction_status: "completed",
        correction_mode: options.correctionMode ?? null,
        correction_error: null,
        grammar_note: persistedCorrection.shortExplanation,
      },
    );
  }
}

export const storageService = {
  async initializeDatabase() {
    const database = await ensureDatabase();
    return cloneDatabase(database);
  },

  async loadDatabase() {
    const database = await ensureDatabase({ persistCleaned: false });
    return cloneDatabase(database);
  },

  async saveDatabase(database: PracticeDatabase) {
    const normalized = normalizeImportedDatabase(database);

    await db.documents.put({
      id: PRACTICE_DATABASE_DOCUMENT_ID,
      data: normalized,
      updated_at: new Date().toISOString(),
    });

    return cloneDatabase(normalized);
  },

  async getSettings() {
    const existing = await db.settings.get(SETTINGS_RECORD_ID);
    return existing ?? createDefaultSettings();
  },

  async saveSettings(settings: AppSettings) {
    const nextSettings = {
      ...settings,
      updatedAt: new Date().toISOString(),
    };

    await db.settings.put(nextSettings);
    return nextSettings;
  },

  async addOrUpdateMistake(mistake: MistakeInput) {
    const database = await this.loadDatabase();
    const mistakeId = addOrUpdateMistakeInDatabase(database, mistake);

    await this.saveDatabase(database);
    return mistakeId;
  },

  async addSentence(
    original: string,
    corrected: string,
    mistakes: MistakeInput[],
    options: AddSentenceOptions = {},
  ) {
    const database = await this.loadDatabase();
    const sentence = addSentenceToDatabase(database, original, corrected, mistakes, options);

    await this.saveDatabase(database);
    return sentence;
  },

  async getAllSentences() {
    const database = await this.loadDatabase();
    return database.sentences;
  },

  async getAllMistakes() {
    const database = await this.loadDatabase();
    return database.mistakes;
  },

  async getMistakeLibraryItems(): Promise<MistakeLibraryItem[]> {
    const database = await this.loadDatabase();

    return database.mistakes.map((mistake) => {
      const linkedCards = database.review_cards.filter(
        (card) => card.mistake_id === String(mistake.id),
      );
      const hasIgnored = linkedCards.some((card) => card.is_ignored);
      const hasActive = linkedCards.some(
        (card) => !card.is_ignored && !card.is_mastered,
      );

      return {
        ...mistake,
        ignored_for_review: hasIgnored && !hasActive,
      };
    });
  },

  async getAllReviewCards() {
    const database = await this.loadDatabase();
    return database.review_cards;
  },

  async exportDatabase(): Promise<ExportDatabaseResult> {
    const database = await this.loadDatabase();
    database.metadata.last_backup = toDatabaseDate();
    const savedDatabase = await this.saveDatabase(database);
    const json = JSON.stringify(savedDatabase, null, 2);
    const filename = "database.json";

    await triggerJsonDownload(filename, json);

    return {
      filename,
      json,
      database: savedDatabase,
    };
  },

  async importDatabase(source: ImportSource) {
    let parsed: unknown;

    try {
      parsed = await parseImportSource(source);
    } catch (error) {
      throw new Error(
        error instanceof Error
          ? error.message
          : "The imported JSON file could not be read.",
      );
    }

    const normalized = normalizeImportedDatabase(parsed);
    await this.saveDatabase(normalized);
    return normalized;
  },

  async resetDatabase() {
    const emptyDatabase = createEmptyPracticeDatabase();
    await this.saveDatabase(emptyDatabase);
    return emptyDatabase;
  },

  async getTotalSentences() {
    const database = await this.loadDatabase();
    return database.sentences.length;
  },

  async getTotalMistakes() {
    const database = await this.loadDatabase();
    return database.mistakes.length;
  },

  async getMistakeCountByCategory() {
    const database = await this.loadDatabase();

    return database.mistakes.reduce<Record<MistakeCategory, number>>(
      (counts, mistake) => {
        counts[mistake.type] += mistake.count;
        return counts;
      },
      {
        Preposition: 0,
        Collocation: 0,
        "Gender / Article": 0,
        "Verb / Tense": 0,
        Structure: 0,
        "Natural Expression": 0,
      },
    );
  },

  async getTopMistakes(limit = 5) {
    const database = await this.loadDatabase();

    return [...database.mistakes]
      .sort((left, right) => {
        if (left.count === right.count) {
          return right.last_seen.localeCompare(left.last_seen);
        }

        return right.count - left.count;
      })
      .slice(0, limit);
  },

  async getReviewPool(category: ReviewCategoryFilter = "All", limit?: number) {
    const database = await this.loadDatabase();
    const filtered = database.review_cards.filter((card) => {
      if (card.is_ignored) {
        return false;
      }

      if (card.is_mastered) {
        return false;
      }

      if (category !== "All" && card.category !== category) {
        return false;
      }

      return true;
    });

    const sorted = filtered.sort((left, right) =>
      compareReviewPriority(left, right, database.mistakes),
    );
    return typeof limit === "number" ? sorted.slice(0, limit) : sorted;
  },

  async recordReviewCardResult(
    reviewCardId: string,
    outcome: "correct" | "wrong",
  ) {
    const database = await this.loadDatabase();
    const reviewCard = database.review_cards.find((item) => item.id === reviewCardId);

    if (!reviewCard) {
      throw new Error(`Review card ${reviewCardId} was not found.`);
    }

    reviewCard.review_total_attempts += 1;
    reviewCard.last_reviewed_at = new Date().toISOString();
    reviewCard.updated_at = reviewCard.last_reviewed_at;

    if (outcome === "correct") {
      reviewCard.review_total_correct += 1;
      reviewCard.review_correct_streak += 1;

      if (reviewCard.review_correct_streak >= 3) {
        reviewCard.is_mastered = true;
      }
    } else {
      reviewCard.review_correct_streak = 0;
      reviewCard.is_mastered = false;
    }

    await this.saveDatabase(database);
    return { ...reviewCard };
  },

  async setReviewCardIgnored(reviewCardId: string, ignored: boolean) {
    const database = await this.loadDatabase();
    const reviewCard = database.review_cards.find((item) => item.id === reviewCardId);

    if (!reviewCard) {
      throw new Error(`Review card ${reviewCardId} was not found.`);
    }

    reviewCard.is_ignored = ignored;
    reviewCard.ignored_at = ignored ? new Date().toISOString() : null;
    reviewCard.updated_at = new Date().toISOString();

    await this.saveDatabase(database);
    return { ...reviewCard };
  },

  async saveSessionWithCorrections(
    session: PracticeSession,
    corrections: SentenceCorrection[],
    options: {
      correctionMode?: CorrectionMode | null;
      createdAtOverride?: string;
    } = {},
  ) {
    const database = await this.loadDatabase();
    persistCompletedSessionCorrections(database, session, corrections, options);

    await this.saveDatabase(database);
  },

  async savePendingSessionCorrection(
    session: PracticeSession,
    sentences: string[],
    options: {
      correctionMode: CorrectionMode;
      correctionError?: string;
    },
  ) {
    const database = await this.loadDatabase();

    for (const sentence of sentences) {
      addSentenceToDatabase(database, sentence, sentence, [], {
        date: session.createdAt,
        created_at: session.createdAt,
        session_id: session.id,
        source_type: session.type,
        correction_status: "failed",
        correction_mode: options.correctionMode,
        correction_error: options.correctionError ?? null,
      });
    }

    await this.saveDatabase(database);
  },

  async getSessionRetryInput(sessionId: string): Promise<SessionRetryInput> {
    const database = await this.loadDatabase();
    const sessionSentences = database.sentences.filter(
      (sentence) => sentence.session_id === sessionId,
    );

    if (sessionSentences.length === 0) {
      throw new Error(`Session ${sessionId} was not found.`);
    }

    if (sessionStatusFromSentences(sessionSentences) !== "failed") {
      throw new Error("Only failed Gemini sessions can be retried.");
    }

    return toRetryInput(sessionId, sessionSentences);
  },

  async replacePendingSessionCorrection(
    session: PracticeSession,
    corrections: SentenceCorrection[],
    options: {
      correctionMode?: CorrectionMode | null;
      createdAtOverride?: string;
    } = {},
  ) {
    const database = await this.loadDatabase();

    removeSessionSentences(database, session.id);
    persistCompletedSessionCorrections(database, session, corrections, options);

    await this.saveDatabase(database);
  },

  async updateSessionCorrectionFailure(
    sessionId: string,
    options: {
      correctionMode?: CorrectionMode | null;
      correctionError?: string;
    },
  ) {
    const database = await this.loadDatabase();
    let updated = false;

    for (const sentence of database.sentences) {
      if (sentence.session_id !== sessionId) {
        continue;
      }

      sentence.correction_status = "failed";
      sentence.correction_mode =
        options.correctionMode === undefined ? sentence.correction_mode : options.correctionMode;
      sentence.correction_error = options.correctionError ?? null;
      updated = true;
    }

    if (!updated) {
      throw new Error(`Session ${sessionId} was not found.`);
    }

    await this.saveDatabase(database);
  },

  async getCorrectionsBySessionId(sessionId: string) {
    const database = await this.loadDatabase();

    return database.sentences
      .filter(
        (sentence) =>
          sentence.session_id === sessionId && sentence.correction_status === "completed",
      )
      .sort((left, right) => {
        const byTimestamp = sentenceTimestamp(left).localeCompare(sentenceTimestamp(right));
        return byTimestamp !== 0 ? byTimestamp : left.id - right.id;
      })
      .map((sentence, index) => toSentenceCorrection(sentence, database.mistakes, index));
  },

  async getSessionReviewItems(sessionId: string): Promise<PracticeReviewItem[]> {
    const database = await this.loadDatabase();
    const sessionSentences = database.sentences
      .filter(
        (sentence) =>
          sentence.session_id === sessionId && sentence.correction_status === "completed",
      )
      .sort((left, right) => {
        const byTimestamp = sentenceTimestamp(left).localeCompare(sentenceTimestamp(right));
        return byTimestamp !== 0 ? byTimestamp : left.id - right.id;
      });
    const sentenceById = new Map(sessionSentences.map((sentence) => [String(sentence.id), sentence]));

    return database.review_cards
      .filter((card) => sentenceById.has(card.sentence_id))
      .sort((left, right) => {
        const leftSentence = sentenceById.get(left.sentence_id);
        const rightSentence = sentenceById.get(right.sentence_id);

        if (!leftSentence || !rightSentence) {
          return left.id.localeCompare(right.id);
        }

        const bySentence = sentenceTimestamp(leftSentence).localeCompare(
          sentenceTimestamp(rightSentence),
        );

        if (bySentence !== 0) {
          return bySentence;
        }

        if (left.sentence_id !== right.sentence_id) {
          return Number(left.sentence_id) - Number(right.sentence_id);
        }

        return left.id.localeCompare(right.id);
      })
      .map((card) => ({
        id: card.id,
        label: reviewItemLabel(card),
        category: card.category,
        isIgnored: card.is_ignored,
      }));
  },

  async getRecentSessions(limit = 6): Promise<SessionSummary[]> {
    const database = await this.loadDatabase();
    const groupedSessions = groupSentencesBySession(database.sentences);

    return [...groupedSessions.entries()]
      .map(([sessionId, sentences]) => toSessionSummary(sessionId, sentences))
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .slice(0, limit);
  },

  async getPracticeHistory(
    filter: "all" | PracticeType = "all",
  ): Promise<HistorySessionSummary[]> {
    const database = await this.loadDatabase();
    const groupedSessions = groupSentencesBySession(database.sentences);

    return [...groupedSessions.entries()]
      .map(([sessionId, sentences]) => toSessionSummary(sessionId, sentences))
      .filter((session) => filter === "all" || session.type === filter)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  },

  async getPracticeHistoryDetail(sessionId: string): Promise<HistorySessionDetail> {
    const database = await this.loadDatabase();
    const sessionSentences = groupSentencesBySession(database.sentences).get(sessionId) ?? [];

    if (sessionSentences.length === 0) {
      throw new Error(`Session ${sessionId} was not found.`);
    }

    const summary = toSessionSummary(sessionId, sessionSentences);
    const corrections = sessionSentences
      .filter((sentence) => sentence.correction_status === "completed")
      .sort((left, right) => {
        const byTimestamp = sentenceTimestamp(left).localeCompare(sentenceTimestamp(right));
        return byTimestamp !== 0 ? byTimestamp : left.id - right.id;
      })
      .map((sentence, index) => toSentenceCorrection(sentence, database.mistakes, index));

    return {
      ...summary,
      corrections,
    };
  },

  async getStorageStats() {
    const database = await this.loadDatabase();

    return {
      sessionCount: collectSessionCount(database.sentences),
      correctionCount: database.sentences.length,
      totalSentences: database.sentences.length,
      totalMistakes: database.mistakes.length,
    };
  },

  async getReviewCorrections(limit = 60): Promise<ReviewCorrectionItem[]> {
    const database = await this.loadDatabase();

    return [...database.sentences]
      .filter(reviewableSentence)
      .sort((left, right) =>
        sentenceTimestamp(right).localeCompare(sentenceTimestamp(left)),
      )
      .slice(0, limit)
      .map((sentence) => toReviewCorrectionItem(sentence, database.mistakes));
  },
};
