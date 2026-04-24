import type { CorrectionMode, CorrectionStatus, PracticeType } from "@/types/practice";

export const MISTAKE_CATEGORIES = [
  "Preposition",
  "Collocation",
  "Gender / Article",
  "Verb / Tense",
  "Structure",
  "Natural Expression",
] as const;

export type MistakeCategory = (typeof MISTAKE_CATEGORIES)[number];
export type ReviewCategoryFilter = MistakeCategory | "All";

export interface DatabaseMetadata {
  created_at: string;
  last_backup: string | null;
  total_sentences: number;
  total_mistakes: number;
  version: number;
}

export interface SentenceRecord {
  id: number;
  original: string;
  corrected: string;
  mistake_ids: number[];
  date: string;
  created_at?: string;
  session_id?: string;
  source_type: PracticeType;
  correction_status: CorrectionStatus;
  correction_mode: CorrectionMode | null;
  correction_error: string | null;
}

export interface MistakeRecord {
  id: number;
  type: MistakeCategory;
  wrong: string;
  correct: string;
  normalized_wrong: string;
  normalized_correct: string;
  canonical_pattern: string | null;
  wrong_sentence: string | null;
  correct_sentence: string;
  count: number;
  last_seen: string;
  last_seen_at: string;
}

export interface ReviewCardRecord {
  id: string;
  sentence_id: string;
  mistake_id: string;
  category: MistakeCategory;
  prompt_sentence: string;
  wrong_text: string;
  correct_text: string;
  full_corrected_sentence: string;
  grammar_note: string | null;
  review_total_attempts: number;
  review_total_correct: number;
  review_correct_streak: number;
  last_reviewed_at: string | null;
  is_mastered: boolean;
  is_ignored: boolean;
  ignored_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MistakeLibraryItem extends MistakeRecord {
  ignored_for_review: boolean;
}

export interface PracticeDatabase {
  metadata: DatabaseMetadata;
  sentences: SentenceRecord[];
  mistakes: MistakeRecord[];
  review_cards: ReviewCardRecord[];
}

export interface PracticeDatabaseDocument {
  id: string;
  data: PracticeDatabase;
  updated_at: string;
}

export interface MistakeInput {
  type: MistakeCategory;
  wrong: string;
  correct: string;
  example?: string;
  wrong_sentence?: string | null;
  correct_sentence?: string;
  last_seen?: string;
  last_seen_at?: string;
}

export interface AddSentenceOptions {
  date?: string;
  created_at?: string;
  session_id?: string;
  grammar_note?: string | null;
  source_type?: PracticeType;
  correction_status?: CorrectionStatus;
  correction_mode?: CorrectionMode | null;
  correction_error?: string | null;
}

export interface ExportDatabaseResult {
  filename: string;
  json: string;
  database: PracticeDatabase;
}
