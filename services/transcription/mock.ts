import { splitIntoSentences } from "@/lib/sentence-utils";

import type { TranscriptionResult, TranscriptionService } from "./types";

function createMockTranscript() {
  return "Bonjour, je pratique mon francais aujourd'hui. Je veux parler plus naturellement et corriger mes erreurs.";
}

export const mockTranscriptionService: TranscriptionService = {
  mode: "mock",
  async transcribe(): Promise<TranscriptionResult> {
    const text = createMockTranscript();
    const segments = splitIntoSentences(text).map((sentence, index) => ({
      start: index * 2.8,
      end: index * 2.8 + 2.4,
      text: sentence,
      speaker: null,
    }));

    return {
      text,
      segments,
      engine: "mock-transcription",
      mode: "mock",
      fallbackUsed: false,
      durationMs: 120,
    };
  },
};
