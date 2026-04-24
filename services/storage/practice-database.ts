import {
  areTextsEquivalentForComparison,
  hasMeaningfulComparisonText,
} from "@/lib/text-normalization";
import { createTokenDiff } from "@/lib/token-diff";
import {
  MISTAKE_CATEGORIES,
  type AddSentenceOptions,
  type MistakeCategory,
  type MistakeInput,
  type MistakeRecord,
  type PracticeDatabase,
  type ReviewCardRecord,
  type SentenceRecord,
} from "@/types/database";
import type {
  CorrectionMode,
  CorrectionStatus,
  ErrorType,
  InlineCorrectionNote,
  PracticeType,
  PracticeSession,
  SentenceCorrection,
} from "@/types/practice";

export const PRACTICE_DATABASE_DOCUMENT_ID = "practice-database";
export const PRACTICE_DATABASE_VERSION = 8;

const FRENCH_PREPOSITIONS = new Set([
  "a",
  "à",
  "à",
  "apres",
  "après",
  "au",
  "aupres",
  "auprès",
  "aux",
  "avec",
  "avant",
  "chez",
  "contre",
  "dans",
  "de",
  "dedans",
  "depuis",
  "derriere",
  "derrière",
  "des",
  "dessous",
  "dessus",
  "devant",
  "dès",
  "durant",
  "en",
  "entre",
  "envers",
  "hors",
  "jusque",
  "jusqu",
  "loin",
  "malgre",
  "malgré",
  "outre",
  "par",
  "parmi",
  "pendant",
  "pour",
  "près",
  "sans",
  "selon",
  "sous",
  "sur",
  "vers",
  "via",
]);

const BOUNDARY_PUNCTUATION = /^[\s"'`“”‘’«»()[\]{}.,;:!?…-]+|[\s"'`“”‘’«»()[\]{}.,;:!?…-]+$/g;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

interface NormalizedMistakeCandidate {
  type: MistakeCategory;
  wrong: string;
  correct: string;
  normalized_wrong: string;
  normalized_correct: string;
  canonical_pattern: string | null;
  wrong_sentence: string | null;
  correct_sentence: string;
  last_seen: string;
  last_seen_at: string;
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function nextNumericId(items: Array<{ id: number }>) {
  return items.reduce((maxId, item) => Math.max(maxId, item.id), 0) + 1;
}

function trimText(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function unifyApostrophes(value: string) {
  return value.replace(/[’‘`´]/g, "'");
}

function stripBoundaryPunctuation(value: string) {
  return value.replace(BOUNDARY_PUNCTUATION, "");
}

function tokenizePattern(value: string) {
  return value.split(/\s+/).filter(Boolean);
}

export function toDatabaseDate(value: Date | string = new Date()) {
  const date = typeof value === "string" ? new Date(value) : value;

  if (Number.isNaN(date.getTime())) {
    return toDatabaseDate(new Date());
  }

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function cleanStoredText(value: string) {
  return stripBoundaryPunctuation(trimText(unifyApostrophes(value)));
}

export function normalizePatternText(value: string) {
  return cleanStoredText(value).toLocaleLowerCase("fr");
}

function hasMeaningfulText(value: string) {
  return LETTER_OR_DIGIT.test(value);
}

function toCount(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 1;
  }

  return Math.max(1, Math.floor(value));
}

function toNonNegativeInteger(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.floor(value));
}

function toReviewedAt(value: unknown) {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
}

function toSeenAt(value: unknown, fallbackDate?: string) {
  if (typeof value === "string" && value.trim()) {
    const date = new Date(value);

    if (!Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }

  if (typeof fallbackDate === "string" && fallbackDate.trim()) {
    return toTimestamp(`${fallbackDate}T00:00:00.000Z`);
  }

  return toTimestamp();
}

function createDefaultReviewFields() {
  return {
    review_total_attempts: 0,
    review_total_correct: 0,
    review_correct_streak: 0,
    last_reviewed_at: null,
    is_mastered: false,
    is_ignored: false,
    ignored_at: null,
  };
}

function normalizeReviewFields(input: {
  review_total_attempts?: unknown;
  review_total_correct?: unknown;
  review_correct_streak?: unknown;
  last_reviewed_at?: unknown;
  is_mastered?: unknown;
  is_ignored?: unknown;
  ignored_at?: unknown;
}) {
  const defaults = createDefaultReviewFields();
  const review_total_attempts = toNonNegativeInteger(
    input.review_total_attempts ?? defaults.review_total_attempts,
  );
  const review_total_correct = Math.min(
    review_total_attempts,
    toNonNegativeInteger(input.review_total_correct ?? defaults.review_total_correct),
  );
  const review_correct_streak = toNonNegativeInteger(
    input.review_correct_streak ?? defaults.review_correct_streak,
  );
  const last_reviewed_at = toReviewedAt(
    input.last_reviewed_at ?? defaults.last_reviewed_at,
  );
  const is_mastered =
    input.is_mastered === true || review_correct_streak >= 3 || defaults.is_mastered;
  const is_ignored = input.is_ignored === true || defaults.is_ignored;
  const ignored_at = is_ignored
    ? toReviewedAt(input.ignored_at ?? defaults.ignored_at)
    : null;

  return {
    review_total_attempts,
    review_total_correct,
    review_correct_streak,
    last_reviewed_at,
    is_mastered,
    is_ignored,
    ignored_at,
  };
}

function toTimestamp(value: Date | string = new Date()) {
  const date = typeof value === "string" ? new Date(value) : value;

  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString();
  }

  return date.toISOString();
}

function sentenceCreatedAt(sentence: SentenceRecord) {
  return sentence.created_at ?? `${sentence.date}T00:00:00.000Z`;
}

function normalizeSourceType(value: unknown): PracticeType {
  return value === "speaking" ? "speaking" : "writing";
}

function normalizeCorrectionStatus(value: unknown): CorrectionStatus {
  return value === "failed" ? "failed" : "completed";
}

function normalizeCorrectionMode(value: unknown): CorrectionMode | null {
  if (value === "mock" || value === "gemini" || value === "openai") {
    return value;
  }

  return null;
}

function compactCorrectionError(value: string | null | undefined) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = trimText(unifyApostrophes(value));

  if (!normalized) {
    return null;
  }

  return normalized.slice(0, 240);
}

function compactGrammarNote(value: string | null | undefined) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = trimText(unifyApostrophes(value));

  if (!normalized) {
    return null;
  }

  const firstLine = normalized.split(/[\n\r]+/)[0] ?? normalized;
  const firstSentence = firstLine.split(/(?<=[.!?])\s+/)[0] ?? firstLine;
  const trimmed = firstSentence.trim();

  if (!trimmed || trimmed.length > 90) {
    return null;
  }

  return trimmed;
}

function reviewCardId(sentenceId: number | string, mistakeId: number | string) {
  return `review-card:${sentenceId}:${mistakeId}`;
}

function findSubstringIndex(source: string, value: string) {
  const directMatch = source.indexOf(value);

  if (directMatch >= 0) {
    return directMatch;
  }

  const normalizedSource = unifyApostrophes(source).toLocaleLowerCase("fr");
  const normalizedValue = unifyApostrophes(value).toLocaleLowerCase("fr");
  return normalizedSource.indexOf(normalizedValue);
}

export function buildPromptSentence(
  correctedSentence: string,
  wrongText: string,
  correctText: string,
) {
  if (!correctedSentence || !wrongText || !correctText) {
    return correctedSentence;
  }

  const matchIndex = findSubstringIndex(correctedSentence, correctText);

  if (matchIndex < 0) {
    return correctedSentence;
  }

  return `${correctedSentence.slice(0, matchIndex)}${wrongText}${correctedSentence.slice(
    matchIndex + correctText.length,
  )}`;
}

function updateMetadata(
  database: PracticeDatabase,
  metadata?: Partial<PracticeDatabase["metadata"]>,
) {
  database.metadata = {
    created_at: metadata?.created_at ?? database.metadata.created_at,
    last_backup:
      metadata?.last_backup === undefined
        ? database.metadata.last_backup
        : metadata.last_backup,
    total_sentences: database.sentences.length,
    total_mistakes: database.mistakes.length,
    version: PRACTICE_DATABASE_VERSION,
  };
}

function ensureSerializableDatabase(input: PracticeDatabase): PracticeDatabase {
  return {
    metadata: {
      created_at: input.metadata.created_at,
      last_backup: input.metadata.last_backup,
      total_sentences: input.sentences.length,
      total_mistakes: input.mistakes.length,
      version: PRACTICE_DATABASE_VERSION,
    },
    sentences: [...input.sentences].sort((left, right) => left.id - right.id),
    mistakes: [...input.mistakes].sort((left, right) => left.id - right.id),
    review_cards: [...input.review_cards].sort((left, right) =>
      left.created_at === right.created_at
        ? left.id.localeCompare(right.id)
        : left.created_at.localeCompare(right.created_at),
    ),
  };
}

function mistakeMergeKey(candidate: Pick<NormalizedMistakeCandidate, "type" | "normalized_wrong" | "normalized_correct">) {
  return `${candidate.type}\u0000${candidate.normalized_wrong}\u0000${candidate.normalized_correct}`;
}

function looksLikePrepositionPattern(wrong: string, correct: string) {
  const tokens = [...tokenizePattern(normalizePatternText(wrong)), ...tokenizePattern(normalizePatternText(correct))];
  return tokens.some((token) => FRENCH_PREPOSITIONS.has(token));
}

function mapErrorTypeToCategory(errorType: ErrorType | undefined): MistakeCategory {
  switch (errorType) {
    case "agreement":
    case "articles":
      return "Gender / Article";
    case "conjugation":
      return "Verb / Tense";
    case "word-choice":
      return "Collocation";
    case "register":
    case "spelling":
      return "Natural Expression";
    case "syntax":
    case "grammar":
    default:
      return "Structure";
  }
}

export function mapToMistakeCategory(
  rawType: unknown,
  options: { wrong?: string; correct?: string; fallback?: MistakeCategory } = {},
): MistakeCategory {
  if (
    typeof rawType === "string" &&
    MISTAKE_CATEGORIES.includes(rawType as MistakeCategory)
  ) {
    return rawType as MistakeCategory;
  }

  const text = typeof rawType === "string" ? rawType.toLocaleLowerCase("fr") : "";

  if (
    text.includes("preposition") ||
    text.includes("préposition") ||
    looksLikePrepositionPattern(options.wrong ?? "", options.correct ?? "")
  ) {
    return "Preposition";
  }

  if (
    text.includes("article") ||
    text.includes("gender") ||
    text.includes("genre") ||
    text.includes("agreement") ||
    text.includes("accord")
  ) {
    return "Gender / Article";
  }

  if (
    text.includes("verb") ||
    text.includes("verbe") ||
    text.includes("tense") ||
    text.includes("temps") ||
    text.includes("conjug")
  ) {
    return "Verb / Tense";
  }

  if (
    text.includes("collocation") ||
    text.includes("word-choice") ||
    text.includes("word choice") ||
    text.includes("mot")
  ) {
    return "Collocation";
  }

  if (
    text.includes("natural") ||
    text.includes("register") ||
    text.includes("idiom") ||
    text.includes("expression") ||
    text.includes("orthographe") ||
    text.includes("spelling")
  ) {
    return "Natural Expression";
  }

  if (
    text.includes("structure") ||
    text.includes("syntax") ||
    text.includes("grammaire") ||
    text.includes("grammar") ||
    text.includes("ordre")
  ) {
    return "Structure";
  }

  return options.fallback ?? "Structure";
}

function isNoiseMistakePattern(wrong: string, correct: string) {
  const cleanedWrong = cleanStoredText(wrong);
  const cleanedCorrect = cleanStoredText(correct);
  const normalizedWrong = normalizePatternText(cleanedWrong);
  const normalizedCorrect = normalizePatternText(cleanedCorrect);

  if (!cleanedWrong && !cleanedCorrect) {
    return true;
  }

  if (normalizedWrong === normalizedCorrect) {
    return true;
  }

  if (!hasMeaningfulText(`${cleanedWrong}${cleanedCorrect}`)) {
    return true;
  }

  return false;
}

function isReusablePatternUnit(wrong: string, correct: string) {
  const wrongTokens = tokenizePattern(cleanStoredText(wrong));
  const correctTokens = tokenizePattern(cleanStoredText(correct));
  const maxTokenCount = Math.max(wrongTokens.length, correctTokens.length);
  const maxLength = Math.max(cleanStoredText(wrong).length, cleanStoredText(correct).length);

  if (maxTokenCount === 0) {
    return false;
  }

  if (maxTokenCount > 5) {
    return false;
  }

  if (maxLength > 48) {
    return false;
  }

  return true;
}

export function buildCanonicalPattern(wrong: string, correct: string) {
  const wrongTokens = tokenizePattern(cleanStoredText(wrong));
  const correctTokens = tokenizePattern(cleanStoredText(correct));

  if (
    wrongTokens.length === 0 ||
    correctTokens.length === 0 ||
    Math.max(wrongTokens.length, correctTokens.length) > 4
  ) {
    return null;
  }

  let prefixLength = 0;
  while (
    prefixLength < wrongTokens.length &&
    prefixLength < correctTokens.length &&
    normalizePatternText(wrongTokens[prefixLength]!) ===
      normalizePatternText(correctTokens[prefixLength]!)
  ) {
    prefixLength += 1;
  }

  let suffixLength = 0;
  while (
    suffixLength < wrongTokens.length - prefixLength &&
    suffixLength < correctTokens.length - prefixLength &&
    normalizePatternText(wrongTokens[wrongTokens.length - 1 - suffixLength]!) ===
      normalizePatternText(correctTokens[correctTokens.length - 1 - suffixLength]!)
  ) {
    suffixLength += 1;
  }

  const wrongMiddle = wrongTokens.slice(
    prefixLength,
    wrongTokens.length - suffixLength,
  );
  const correctMiddle = correctTokens.slice(
    prefixLength,
    correctTokens.length - suffixLength,
  );

  if (
    correctMiddle.length !== 1 ||
    wrongMiddle.length === 0 ||
    wrongMiddle.length > 2
  ) {
    return null;
  }

  const anchor =
    prefixLength > 0
      ? wrongTokens[prefixLength - 1]
      : suffixLength > 0
        ? wrongTokens[wrongTokens.length - suffixLength]
        : null;

  if (!anchor) {
    return null;
  }

  return `${anchor} + ${correctMiddle.join(" ")}`;
}

function normalizeMistakeCandidate(
  input: {
    type: unknown;
    wrong: string;
    correct: string;
    example?: string;
    wrong_sentence?: string | null;
    correct_sentence?: string;
    last_seen?: string;
    last_seen_at?: string;
    canonical_pattern?: unknown;
    fallbackType?: MistakeCategory;
  },
) {
  const wrong = cleanStoredText(input.wrong);
  const correct = cleanStoredText(input.correct);

  if (isNoiseMistakePattern(wrong, correct)) {
    return null;
  }

  const normalized_wrong = normalizePatternText(wrong);
  const normalized_correct = normalizePatternText(correct);
  const type = mapToMistakeCategory(input.type, {
    wrong,
    correct,
    fallback: input.fallbackType,
  });
  const wrong_sentence =
    typeof input.wrong_sentence === "string"
      ? cleanStoredText(input.wrong_sentence) || null
      : null;
  const correct_sentence =
    (typeof input.correct_sentence === "string"
      ? cleanStoredText(input.correct_sentence)
      : "") ||
    (typeof input.example === "string" ? cleanStoredText(input.example) : "") ||
    correct ||
    wrong;
  const rawCanonical =
    typeof input.canonical_pattern === "string"
      ? cleanStoredText(input.canonical_pattern)
      : "";
  const last_seen_at = toSeenAt(input.last_seen_at, input.last_seen);
  const last_seen =
    typeof input.last_seen === "string" && input.last_seen.trim()
      ? toDatabaseDate(input.last_seen)
      : toDatabaseDate(last_seen_at);

  return {
    type,
    wrong,
    correct,
    normalized_wrong,
    normalized_correct,
    canonical_pattern:
      rawCanonical || buildCanonicalPattern(wrong, correct) || null,
    wrong_sentence,
    correct_sentence,
    last_seen,
    last_seen_at,
  } satisfies NormalizedMistakeCandidate;
}

export function createEmptyPracticeDatabase(
  createdAt: string = toDatabaseDate(),
): PracticeDatabase {
  return {
    metadata: {
      created_at: createdAt,
      last_backup: null,
      total_sentences: 0,
      total_mistakes: 0,
      version: PRACTICE_DATABASE_VERSION,
    },
    sentences: [],
    mistakes: [],
    review_cards: [],
  };
}

function upsertMistakeCandidate(
  database: PracticeDatabase,
  candidate: NormalizedMistakeCandidate,
  count = 1,
) {
  const existing = database.mistakes.find(
    (mistake) => mistakeMergeKey(mistake) === mistakeMergeKey(candidate),
  );

  if (existing) {
    existing.count += count;
    if (candidate.last_seen_at.localeCompare(existing.last_seen_at) > 0) {
      existing.last_seen = candidate.last_seen;
      existing.last_seen_at = candidate.last_seen_at;
    }

    if (!existing.wrong_sentence && candidate.wrong_sentence) {
      existing.wrong_sentence = candidate.wrong_sentence;
    }

    if (!existing.correct_sentence && candidate.correct_sentence) {
      existing.correct_sentence = candidate.correct_sentence;
    }

    if (!existing.canonical_pattern && candidate.canonical_pattern) {
      existing.canonical_pattern = candidate.canonical_pattern;
    }

    updateMetadata(database);
    return existing.id;
  }

  const nextMistake: MistakeRecord = {
    id: nextNumericId(database.mistakes),
    type: candidate.type,
    wrong: candidate.wrong,
    correct: candidate.correct,
    normalized_wrong: candidate.normalized_wrong,
    normalized_correct: candidate.normalized_correct,
    canonical_pattern: candidate.canonical_pattern,
    wrong_sentence: candidate.wrong_sentence,
    correct_sentence: candidate.correct_sentence,
    count,
    last_seen: candidate.last_seen,
    last_seen_at: candidate.last_seen_at,
  };

  database.mistakes.push(nextMistake);
  updateMetadata(database);
  return nextMistake.id;
}

export function addOrUpdateMistakeInDatabase(
  database: PracticeDatabase,
  input: MistakeInput,
) {
  const candidate = normalizeMistakeCandidate(input);

  if (!candidate) {
    return null;
  }

  return upsertMistakeCandidate(database, candidate);
}

function linkedMistakeRecord(database: PracticeDatabase, mistakeId: number) {
  return database.mistakes.find((mistake) => mistake.id === mistakeId) ?? null;
}

function linkedSentenceRecord(database: PracticeDatabase, sentenceId: number) {
  return database.sentences.find((sentence) => sentence.id === sentenceId) ?? null;
}

function upsertReviewCard(
  database: PracticeDatabase,
  card: ReviewCardRecord,
) {
  const existing = database.review_cards.find(
    (item) =>
      item.sentence_id === card.sentence_id &&
      item.mistake_id === card.mistake_id,
  );

  if (existing) {
    existing.category = card.category;
    existing.prompt_sentence = card.prompt_sentence;
    existing.wrong_text = card.wrong_text;
    existing.correct_text = card.correct_text;
    existing.full_corrected_sentence = card.full_corrected_sentence;
    existing.grammar_note = existing.grammar_note ?? card.grammar_note;
    existing.updated_at = card.updated_at;
    return existing;
  }

  database.review_cards.push(card);
  return card;
}

function createReviewCardRecord(
  sentence: SentenceRecord,
  mistake: MistakeRecord,
  options: {
    grammar_note?: string | null;
    created_at?: string;
    updated_at?: string;
    review_total_attempts?: unknown;
    review_total_correct?: unknown;
    review_correct_streak?: unknown;
    last_reviewed_at?: unknown;
    is_mastered?: unknown;
    is_ignored?: unknown;
    ignored_at?: unknown;
  } = {},
) {
  const created_at = toTimestamp(options.created_at ?? sentenceCreatedAt(sentence));
  const updated_at = toTimestamp(options.updated_at ?? created_at);
  const reviewState = normalizeReviewFields(options);

  return {
    id: reviewCardId(sentence.id, mistake.id),
    sentence_id: String(sentence.id),
    mistake_id: String(mistake.id),
    category: mistake.type,
    prompt_sentence: buildPromptSentence(
      sentence.corrected,
      mistake.wrong,
      mistake.correct,
    ),
    wrong_text: mistake.wrong,
    correct_text: mistake.correct,
    full_corrected_sentence: sentence.corrected,
    grammar_note: compactGrammarNote(options.grammar_note) ?? null,
    ...reviewState,
    created_at,
    updated_at,
  } satisfies ReviewCardRecord;
}

function ensureReviewCardsForSentence(
  database: PracticeDatabase,
  sentence: SentenceRecord,
  options: {
    grammar_note?: string | null;
    created_at?: string;
    updated_at?: string;
  } = {},
) {
  for (const mistakeId of sentence.mistake_ids) {
    const mistake = linkedMistakeRecord(database, mistakeId);

    if (!mistake) {
      continue;
    }

    upsertReviewCard(
      database,
      createReviewCardRecord(sentence, mistake, options),
    );
  }
}

export function addSentenceToDatabase(
  database: PracticeDatabase,
  original: string,
  corrected: string,
  mistakes: MistakeInput[],
  options: AddSentenceOptions = {},
) {
  const normalizedOriginal = trimText(unifyApostrophes(original));
  const normalizedCorrected = trimText(unifyApostrophes(corrected));

  if (!normalizedOriginal) {
    throw new Error("Sentence original text cannot be empty.");
  }

  if (!normalizedCorrected) {
    throw new Error("Sentence corrected text cannot be empty.");
  }

  const mistakeIds = [
    ...new Set(
      mistakes
        .map((mistake) => addOrUpdateMistakeInDatabase(database, mistake))
        .filter((mistakeId): mistakeId is number => typeof mistakeId === "number"),
    ),
  ];
  const date = options.date ?? options.created_at ?? toDatabaseDate();

  const sentence: SentenceRecord = {
    id: nextNumericId(database.sentences),
    original: normalizedOriginal,
    corrected: normalizedCorrected,
    mistake_ids: mistakeIds,
    date: toDatabaseDate(date),
    created_at:
      typeof options.created_at === "string" && options.created_at.trim()
        ? options.created_at.trim()
        : undefined,
    session_id:
      typeof options.session_id === "string" && options.session_id.trim()
        ? options.session_id.trim()
        : undefined,
    source_type: normalizeSourceType(options.source_type),
    correction_status: normalizeCorrectionStatus(options.correction_status),
    correction_mode: normalizeCorrectionMode(options.correction_mode),
    correction_error: compactCorrectionError(options.correction_error),
  };

  database.sentences.push(sentence);
  ensureReviewCardsForSentence(database, sentence, {
    grammar_note: options.grammar_note ?? null,
    created_at: options.created_at,
    updated_at: options.created_at,
  });
  updateMetadata(database);
  return sentence;
}

function noteLabelContent(note: InlineCorrectionNote | undefined) {
  return `${note?.label ?? ""} ${note?.detail ?? ""}`.trim();
}

function canMergeMistakeInputs(
  previous: MistakeInput | undefined,
  next: MistakeInput,
  correction: SentenceCorrection,
) {
  if (!previous || previous.type !== next.type) {
    return false;
  }

  const combinedWrong = trimText([previous.wrong, next.wrong].filter(Boolean).join(" "));
  const combinedCorrect = trimText([previous.correct, next.correct].filter(Boolean).join(" "));

  if (!isReusablePatternUnit(combinedWrong, combinedCorrect)) {
    return false;
  }

  const originalSentence = trimText(unifyApostrophes(correction.originalSentence));
  const correctedSentence = trimText(unifyApostrophes(correction.correctedSentence));

  return (
    originalSentence.includes(combinedWrong) &&
    correctedSentence.includes(combinedCorrect)
  );
}

function mergeAdjacentMistakeInputs(
  inputs: MistakeInput[],
  correction: SentenceCorrection,
) {
  const merged: MistakeInput[] = [];

  for (const input of inputs) {
    const previous = merged[merged.length - 1];

    if (canMergeMistakeInputs(previous, input, correction)) {
      previous.wrong = trimText([previous.wrong, input.wrong].filter(Boolean).join(" "));
      previous.correct = trimText([previous.correct, input.correct].filter(Boolean).join(" "));
      continue;
    }

    merged.push({ ...input });
  }

  return merged;
}

function createMistakeFromNote(
  note: InlineCorrectionNote,
  correction: SentenceCorrection,
) {
  const wrong = trimText(unifyApostrophes(note.from ?? ""));
  const correct = trimText(unifyApostrophes(note.to ?? ""));

  if (!hasMeaningfulComparisonText(`${wrong}${correct}`)) {
    return null;
  }

  if (areTextsEquivalentForComparison(wrong, correct)) {
    return null;
  }

  if (!isReusablePatternUnit(wrong, correct)) {
    return null;
  }

  const nextMistake: MistakeInput = {
    type: mapToMistakeCategory(noteLabelContent(note), {
      wrong,
      correct,
      fallback: mapErrorTypeToCategory(correction.primaryErrorType),
    }),
    wrong,
    correct,
    wrong_sentence: correction.originalSentence,
    correct_sentence: correction.correctedSentence,
    last_seen: toDatabaseDate(correction.createdAt),
    last_seen_at: correction.createdAt,
  };

  return nextMistake;
}

function createMistakeFromRevisionSegment(
  segment: ReturnType<typeof createTokenDiff>["revisionSegments"][number],
  correction: SentenceCorrection,
  index: number,
) {
  const wrong = segment.from.join(" ").trim();
  const correct = segment.to.join(" ").trim();

  if (!isReusablePatternUnit(wrong, correct)) {
    return null;
  }

  const generatedNote: InlineCorrectionNote = {
    id: `generated-${index}`,
    kind: segment.type as InlineCorrectionNote["kind"],
    from: wrong || undefined,
    to: correct || undefined,
    label: correction.primaryErrorType.replaceAll("-", " "),
  };

  return createMistakeFromNote(generatedNote, correction);
}

export function deriveMistakeInputsFromCorrection(correction: SentenceCorrection) {
  if (areTextsEquivalentForComparison(correction.originalSentence, correction.correctedSentence)) {
    return [];
  }

  const inlineCandidates = (correction.inlineNotes ?? [])
    .map((note) => createMistakeFromNote(note, correction))
    .filter((mistake): mistake is MistakeInput => mistake !== null);

  if (inlineCandidates.length > 0) {
    return mergeAdjacentMistakeInputs(inlineCandidates, correction);
  }

  const diff = createTokenDiff(
    correction.originalSentence,
    correction.correctedSentence,
  );
  const changedSegments = diff.revisionSegments.filter(
    (segment) => segment.type !== "equal",
  );
  const totalChangedTokens = changedSegments.reduce(
    (sum, segment) => sum + segment.from.length + segment.to.length,
    0,
  );

  if (changedSegments.length > 2 || totalChangedTokens > 6) {
    return [];
  }

  const revisionCandidates = changedSegments
    .map((segment, index) => createMistakeFromRevisionSegment(segment, correction, index))
    .filter((mistake): mistake is MistakeInput => mistake !== null);

  return mergeAdjacentMistakeInputs(revisionCandidates, correction);
}

export function buildDatabaseFromLegacyRecords(
  sessions: PracticeSession[],
  corrections: SentenceCorrection[],
) {
  const database = createEmptyPracticeDatabase(
    sessions.length > 0
      ? toDatabaseDate(
          sessions.map((session) => session.createdAt).sort()[0] ?? toDatabaseDate(),
        )
      : toDatabaseDate(),
  );

  const sortedCorrections = [...corrections].sort((left, right) => {
    if (left.createdAt === right.createdAt) {
      return left.sentenceIndex - right.sentenceIndex;
    }

    return left.createdAt.localeCompare(right.createdAt);
  });

  for (const correction of sortedCorrections) {
    addSentenceToDatabase(
      database,
      correction.originalSentence,
      correction.correctedSentence,
      deriveMistakeInputsFromCorrection(correction),
      {
        date: correction.createdAt,
        created_at: correction.createdAt,
        session_id: correction.sessionId,
        grammar_note: correction.shortExplanation,
      },
    );
  }

  updateMetadata(database, {
    created_at:
      sessions.length > 0
        ? toDatabaseDate(sessions.map((session) => session.createdAt).sort()[0]!)
        : database.metadata.created_at,
  });

  return ensureSerializableDatabase(database);
}

function cleanImportedMistakes(
  database: PracticeDatabase,
  rawMistakes: unknown[],
) {
  const mistakeIdMap = new Map<number, number>();

  rawMistakes.forEach((item, index) => {
    if (!isRecord(item)) {
      throw new Error(`Imported mistake at index ${index} is invalid.`);
    }

    const candidate = normalizeMistakeCandidate({
      type: item.type,
      wrong: typeof item.wrong === "string" ? item.wrong : "",
      correct: typeof item.correct === "string" ? item.correct : "",
      wrong_sentence:
        typeof item.wrong_sentence === "string" ? item.wrong_sentence : null,
      correct_sentence:
        typeof item.correct_sentence === "string"
          ? item.correct_sentence
          : typeof item.example === "string"
            ? item.example
            : typeof item.correct === "string"
              ? item.correct
              : typeof item.wrong === "string"
                ? item.wrong
                : "",
      last_seen: typeof item.last_seen === "string" ? item.last_seen : undefined,
      last_seen_at:
        typeof item.last_seen_at === "string" ? item.last_seen_at : undefined,
      canonical_pattern: item.canonical_pattern,
    });

    if (!candidate) {
      return;
    }

    const newId = upsertMistakeCandidate(database, candidate, toCount(item.count));
    const originalId = typeof item.id === "number" ? item.id : index + 1;
    mistakeIdMap.set(originalId, newId);
  });

  return mistakeIdMap;
}

function cleanImportedSentences(
  database: PracticeDatabase,
  rawSentences: unknown[],
  mistakeIdMap: Map<number, number>,
) {
  const sentenceIdMap = new Map<number, number>();

  rawSentences.forEach((item, index) => {
    if (!isRecord(item)) {
      throw new Error(`Imported sentence at index ${index} is invalid.`);
    }

    const original =
      typeof item.original === "string" ? trimText(unifyApostrophes(item.original)) : "";
    const corrected =
      typeof item.corrected === "string"
        ? trimText(unifyApostrophes(item.corrected))
        : "";

    if (!original || !corrected) {
      return;
    }

    const mistake_ids = Array.isArray(item.mistake_ids)
      ? [
          ...new Set(
            item.mistake_ids
              .map((value) => (typeof value === "number" ? mistakeIdMap.get(value) : undefined))
              .filter((value): value is number => typeof value === "number"),
          ),
        ]
      : [];

    const nextSentence: SentenceRecord = {
      id: nextNumericId(database.sentences),
      original,
      corrected,
      mistake_ids,
      date:
        typeof item.date === "string" ? toDatabaseDate(item.date) : toDatabaseDate(),
      created_at:
        typeof item.created_at === "string" && item.created_at.trim()
          ? item.created_at.trim()
          : undefined,
      session_id:
        typeof item.session_id === "string" && item.session_id.trim()
          ? item.session_id.trim()
          : undefined,
      source_type: normalizeSourceType(item.source_type),
      correction_status: normalizeCorrectionStatus(item.correction_status),
      correction_mode: normalizeCorrectionMode(item.correction_mode),
      correction_error:
        typeof item.correction_error === "string"
          ? compactCorrectionError(item.correction_error)
          : null,
    };

    database.sentences.push(nextSentence);
    const originalId = typeof item.id === "number" ? item.id : index + 1;
    sentenceIdMap.set(originalId, nextSentence.id);
  });

  return sentenceIdMap;
}

function toMappedId(
  value: unknown,
  idMap: Map<number, number>,
) {
  if (typeof value === "number") {
    return idMap.get(value) ?? null;
  }

  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    return idMap.get(Number(value.trim())) ?? null;
  }

  return null;
}

function cleanImportedReviewCards(
  database: PracticeDatabase,
  rawReviewCards: unknown[],
  sentenceIdMap: Map<number, number>,
  mistakeIdMap: Map<number, number>,
) {
  rawReviewCards.forEach((item, index) => {
    if (!isRecord(item)) {
      throw new Error(`Imported review card at index ${index} is invalid.`);
    }

    const sentenceId = toMappedId(item.sentence_id, sentenceIdMap);
    const mistakeId = toMappedId(item.mistake_id, mistakeIdMap);

    if (sentenceId === null || mistakeId === null) {
      return;
    }

    const sentence = linkedSentenceRecord(database, sentenceId);
    const mistake = linkedMistakeRecord(database, mistakeId);

    if (!sentence || !mistake) {
      return;
    }

    upsertReviewCard(
      database,
      createReviewCardRecord(sentence, mistake, {
        grammar_note:
          typeof item.grammar_note === "string" ? item.grammar_note : null,
        created_at:
          typeof item.created_at === "string" ? item.created_at : sentenceCreatedAt(sentence),
        updated_at:
          typeof item.updated_at === "string"
            ? item.updated_at
            : typeof item.created_at === "string"
              ? item.created_at
              : sentenceCreatedAt(sentence),
        review_total_attempts: item.review_total_attempts,
        review_total_correct: item.review_total_correct,
        review_correct_streak: item.review_correct_streak,
        last_reviewed_at: item.last_reviewed_at,
        is_mastered: item.is_mastered,
        is_ignored: item.is_ignored,
        ignored_at: item.ignored_at,
      }),
    );
  });
}

function generateMissingReviewCards(database: PracticeDatabase) {
  for (const sentence of database.sentences) {
    ensureReviewCardsForSentence(database, sentence, {
      created_at: sentenceCreatedAt(sentence),
      updated_at: sentenceCreatedAt(sentence),
    });
  }
}

function reviewCardSortTimestamp(card: ReviewCardRecord) {
  return card.updated_at || card.created_at || card.last_reviewed_at || "";
}

function hydrateMistakeSentenceExamples(database: PracticeDatabase) {
  for (const mistake of database.mistakes) {
    const linkedCards = database.review_cards
      .filter((card) => card.mistake_id === String(mistake.id))
      .sort((left, right) =>
        reviewCardSortTimestamp(right).localeCompare(reviewCardSortTimestamp(left)),
      );

    const preferredCard = linkedCards[0];
    const latestSentenceTimestamp =
      linkedCards
        .map((card) => linkedSentenceRecord(database, Number(card.sentence_id)))
        .filter((sentence): sentence is SentenceRecord => Boolean(sentence))
        .map((sentence) => sentenceCreatedAt(sentence))
        .sort((left, right) => right.localeCompare(left))[0] ?? null;
    const candidateSeenAt =
      preferredCard?.updated_at ??
      preferredCard?.created_at ??
      latestSentenceTimestamp ??
      mistake.last_seen_at ??
      null;

    if (!mistake.wrong_sentence) {
      mistake.wrong_sentence =
        preferredCard?.prompt_sentence ??
        linkedCards
          .map((card) => linkedSentenceRecord(database, Number(card.sentence_id))?.original ?? null)
          .find((value): value is string => Boolean(value)) ??
        null;
    }

    if (!mistake.correct_sentence) {
      mistake.correct_sentence =
        preferredCard?.full_corrected_sentence ??
        linkedCards
          .map((card) => linkedSentenceRecord(database, Number(card.sentence_id))?.corrected ?? null)
          .find((value): value is string => Boolean(value)) ??
        mistake.correct ??
        mistake.wrong;
    }

    mistake.last_seen_at = toSeenAt(candidateSeenAt ?? mistake.last_seen_at, mistake.last_seen);
    mistake.last_seen = toDatabaseDate(mistake.last_seen_at);
  }
}

export function normalizeImportedDatabase(input: unknown) {
  if (!isRecord(input)) {
    throw new Error("Imported database JSON must be an object.");
  }

  const rawMetadata = isRecord(input.metadata) ? input.metadata : {};
  const rawMistakes = Array.isArray(input.mistakes) ? input.mistakes : [];
  const rawSentences = Array.isArray(input.sentences) ? input.sentences : [];
  const rawReviewCards = Array.isArray(input.review_cards) ? input.review_cards : [];

  const database = createEmptyPracticeDatabase(
    typeof rawMetadata.created_at === "string"
      ? toDatabaseDate(rawMetadata.created_at)
      : toDatabaseDate(),
  );

  const mistakeIdMap = cleanImportedMistakes(database, rawMistakes);
  const sentenceIdMap = cleanImportedSentences(database, rawSentences, mistakeIdMap);
  cleanImportedReviewCards(database, rawReviewCards, sentenceIdMap, mistakeIdMap);
  generateMissingReviewCards(database);
  hydrateMistakeSentenceExamples(database);

  updateMetadata(database, {
    created_at:
      typeof rawMetadata.created_at === "string"
        ? toDatabaseDate(rawMetadata.created_at)
        : database.metadata.created_at,
    last_backup:
      typeof rawMetadata.last_backup === "string"
        ? toDatabaseDate(rawMetadata.last_backup)
        : rawMetadata.last_backup === null
          ? null
          : database.metadata.last_backup,
  });

  return ensureSerializableDatabase(database);
}
