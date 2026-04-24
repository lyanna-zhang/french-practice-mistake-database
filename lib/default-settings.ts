import type { AppSettings } from "@/types/practice";

export const SETTINGS_RECORD_ID = "app-settings";

export function createDefaultSettings(): AppSettings {
  return {
    id: SETTINGS_RECORD_ID,
    localWhisperEnabled: true,
    localWhisperEndpoint: "http://127.0.0.1:8178/transcribe",
    saveAudioEnabled: false,
    preferredTranscriptionMode: "trnscrb-bridge",
    preferredCorrectionMode: "gemini",
    updatedAt: new Date().toISOString(),
  };
}
