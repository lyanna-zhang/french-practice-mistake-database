export type PracticeType = "writing" | "speaking";

export type ErrorType =
  | "grammar"
  | "agreement"
  | "articles"
  | "conjugation"
  | "word-choice"
  | "register"
  | "spelling"
  | "syntax";

export type TranscriptionMode =
  | "trnscrb-bridge"
  | "local-wrapper-http"
  | "mock"
  | "cloud";

export type CorrectionMode = "mock" | "openai" | "gemini";
export type CorrectionStatus = "completed" | "failed";

export interface DiffOperation {
  type: "replace" | "insert" | "delete";
  from?: string;
  to?: string;
}

export interface InlineCorrectionNote {
  id: string;
  kind: "replace" | "insert" | "delete";
  from?: string;
  to?: string;
  label: string;
  detail?: string;
}

export interface PracticeSession {
  id: string;
  type: PracticeType;
  originalText: string;
  transcriptText?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SentenceCorrection {
  id: string;
  sourceType: PracticeType;
  sessionId: string;
  sentenceIndex: number;
  originalSentence: string;
  correctedSentence: string;
  betterExpression: string;
  shortExplanation: string;
  primaryErrorType: ErrorType;
  errorTypes: ErrorType[];
  grammarTag?: string;
  confidence: number;
  diffs: DiffOperation[];
  inlineNotes?: InlineCorrectionNote[];
  usefulExpressions?: string[];
  createdAt: string;
}

export interface AppSettings {
  id: string;
  localWhisperEnabled: boolean;
  localWhisperEndpoint: string;
  saveAudioEnabled: boolean;
  preferredTranscriptionMode: TranscriptionMode;
  preferredCorrectionMode: CorrectionMode;
  updatedAt: string;
}

export interface SessionSummary extends PracticeSession {
  correctionCount: number;
  correctionStatus: CorrectionStatus;
  correctionError?: string;
  canRetry: boolean;
}

export interface HistorySessionSummary {
  id: string;
  type: PracticeType;
  originalText: string;
  createdAt: string;
  updatedAt: string;
  correctionCount: number;
  correctionStatus: CorrectionStatus;
  correctionError?: string;
  canRetry: boolean;
}

export interface HistorySessionDetail extends HistorySessionSummary {
  corrections: SentenceCorrection[];
}

export interface ReviewCorrectionItem extends SentenceCorrection {
  sessionType: PracticeType;
  sessionCreatedAt: string;
  sessionOriginalText: string;
  sessionTranscriptText?: string;
}

export interface PracticeReviewItem {
  id: string;
  label: string;
  category: string;
  isIgnored: boolean;
}

export interface PracticePrompt {
  id: string;
  title: string;
  prompt: string;
  suggestedLength: string;
  speakingHint?: string;
}
