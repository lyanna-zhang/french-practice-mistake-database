import type { TranscriptionMode } from "@/types/practice";

export interface TranscriptionSegment {
  start: number;
  end: number;
  text: string;
  speaker?: string | null;
}

export interface TranscriptionResult {
  text: string;
  segments: TranscriptionSegment[];
  engine: string;
  mode: TranscriptionMode;
  fallbackUsed: boolean;
  durationMs?: number;
  error?: string;
}

export interface ClientTranscriptionRequest {
  audioBlob: Blob;
  mimeType: string;
  language?: string;
  preferredMode?: TranscriptionMode;
  endpoint?: string;
  localWhisperEnabled?: boolean;
}

export interface ServerTranscriptionRequest {
  audioFilePath: string;
  language?: string;
  preferredMode?: TranscriptionMode;
  endpoint?: string;
}

export interface TranscriptionService {
  mode: TranscriptionMode;
  transcribe(input: ServerTranscriptionRequest): Promise<TranscriptionResult>;
}

export interface TranscriptionRoutePayload {
  ok: boolean;
  data: TranscriptionResult;
}
