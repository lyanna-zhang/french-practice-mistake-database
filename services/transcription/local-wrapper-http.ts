import { readFile } from "node:fs/promises";

import type { ServerTranscriptionRequest, TranscriptionResult, TranscriptionService } from "./types";

function normalizeHttpPayload(payload: Record<string, unknown>): TranscriptionResult {
  const text = typeof payload.text === "string" ? payload.text : "";
  const rawSegments = Array.isArray(payload.segments) ? payload.segments : [];

  return {
    text,
    segments: rawSegments.map((segment, index) => {
      const value = segment as Record<string, unknown>;

      return {
        start: typeof value.start === "number" ? value.start : index,
        end: typeof value.end === "number" ? value.end : index + 1,
        text: typeof value.text === "string" ? value.text : "",
        speaker:
          typeof value.speaker === "string" || value.speaker === null
            ? value.speaker
            : null,
      };
    }),
    engine: typeof payload.engine === "string" ? payload.engine : "local-wrapper-http",
    mode: "local-wrapper-http",
    fallbackUsed: false,
    durationMs: typeof payload.processingMs === "number" ? payload.processingMs : undefined,
  };
}

export const localWrapperHttpTranscriptionService: TranscriptionService = {
  mode: "local-wrapper-http",
  async transcribe(input: ServerTranscriptionRequest) {
    if (!input.endpoint) {
      throw new Error("No local Whisper endpoint configured for local-wrapper-http mode.");
    }

    const bytes = await readFile(input.audioFilePath);
    const formData = new FormData();
    formData.append(
      "file",
      new File([bytes], "recording.webm", { type: "audio/webm" }),
    );
    formData.append("language", input.language ?? "fr");

    const response = await fetch(input.endpoint, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      throw new Error(`Local wrapper endpoint responded with ${response.status}.`);
    }

    const payload = (await response.json()) as Record<string, unknown>;
    return normalizeHttpPayload(payload);
  },
};
