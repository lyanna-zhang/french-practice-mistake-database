import type { TranscriptionService } from "./types";

export const cloudTranscriptionService: TranscriptionService = {
  mode: "cloud",
  async transcribe() {
    throw new Error("Cloud transcription is not configured in this local-first MVP.");
  },
};
