import type { TranscriptionResult, TranscriptionSegment } from "@/services/transcription/types";

export function normalizeTranscriptionSegments(rawSegments: unknown): TranscriptionSegment[] {
  if (!Array.isArray(rawSegments)) {
    return [];
  }

  const segments = rawSegments
    .map((segment): TranscriptionSegment | null => {
      const value = segment as Record<string, unknown>;

      if (typeof value.text !== "string") {
        return null;
      }

      return {
        start: typeof value.start === "number" ? value.start : 0,
        end: typeof value.end === "number" ? value.end : 0,
        text: value.text,
        speaker:
          typeof value.speaker === "string" || value.speaker === null
            ? value.speaker
            : null,
        };
    })
    .filter((segment): segment is TranscriptionSegment => segment !== null);

  return segments;
}

export function normalizeBridgePayload(
  payload: Record<string, unknown>,
  mode: TranscriptionResult["mode"],
): TranscriptionResult {
  return {
    text: typeof payload.text === "string" ? payload.text : "",
    segments: normalizeTranscriptionSegments(payload.segments),
    engine: typeof payload.engine === "string" ? payload.engine : mode,
    mode,
    fallbackUsed: false,
    durationMs: typeof payload.durationMs === "number" ? payload.durationMs : undefined,
    error: typeof payload.error === "string" ? payload.error : undefined,
  };
}
