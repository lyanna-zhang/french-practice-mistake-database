import { cloudTranscriptionService } from "@/services/transcription/cloud";
import { localWrapperHttpTranscriptionService } from "@/services/transcription/local-wrapper-http";
import { mockTranscriptionService } from "@/services/transcription/mock";
import type {
  ServerTranscriptionRequest,
  TranscriptionResult,
  TranscriptionService,
} from "@/services/transcription/types";

import { trnscrbBridgeTranscriptionService } from "./trnscrb-bridge";

function resolvePrimaryService(
  preferredMode: ServerTranscriptionRequest["preferredMode"],
): TranscriptionService {
  switch (preferredMode) {
    case "mock":
      return mockTranscriptionService;
    case "local-wrapper-http":
      return localWrapperHttpTranscriptionService;
    case "cloud":
      return cloudTranscriptionService;
    case "trnscrb-bridge":
    default:
      return trnscrbBridgeTranscriptionService;
  }
}

export async function transcribeWithFallback(
  input: ServerTranscriptionRequest & { localWhisperEnabled?: boolean },
): Promise<TranscriptionResult> {
  const preferredMode = input.localWhisperEnabled === false ? "mock" : input.preferredMode;
  const primaryService = resolvePrimaryService(preferredMode);

  try {
    return await primaryService.transcribe({
      audioFilePath: input.audioFilePath,
      endpoint: input.endpoint,
      language: input.language,
      preferredMode,
    });
  } catch (error) {
    const fallback = await mockTranscriptionService.transcribe(input);
    return {
      ...fallback,
      fallbackUsed: primaryService.mode !== "mock",
      error: error instanceof Error ? error.message : "Transcription failed.",
    };
  }
}
