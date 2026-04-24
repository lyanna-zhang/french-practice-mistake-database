import type {
  CorrectionMode,
  CorrectionStatus,
  PracticeType,
  SentenceCorrection,
} from "@/types/practice";

export interface CorrectionRequest {
  sessionId: string;
  sourceType: PracticeType;
  text: string;
  sentences: string[];
}

export interface CorrectionRouteRequest extends CorrectionRequest {
  preferredMode?: CorrectionMode;
}

export interface CorrectionRoutePayload {
  ok: boolean;
  data: {
    corrections: SentenceCorrection[];
    status: CorrectionStatus;
    mode: CorrectionMode;
    fallbackUsed: boolean;
    error?: string;
  };
}

export interface CorrectionExecution {
  corrections: SentenceCorrection[];
  status: CorrectionStatus;
  mode: CorrectionMode;
  fallbackUsed: boolean;
  error?: string;
}

export interface CorrectionService {
  correct(
    input: CorrectionRequest,
    options?: { preferredMode?: CorrectionMode },
  ): Promise<CorrectionExecution>;
}
