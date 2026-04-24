import type { ClientTranscriptionRequest, TranscriptionRoutePayload, TranscriptionResult } from "./types";

export async function transcribeViaAppApi(
  input: ClientTranscriptionRequest,
): Promise<TranscriptionResult> {
  const formData = new FormData();
  formData.append(
    "audio",
    new File([input.audioBlob], "recording.webm", { type: input.mimeType }),
  );
  formData.append("language", input.language ?? "fr");
  formData.append("preferredMode", input.preferredMode ?? "trnscrb-bridge");
  formData.append("localWhisperEnabled", String(input.localWhisperEnabled ?? true));

  if (input.endpoint) {
    formData.append("endpoint", input.endpoint);
  }

  const response = await fetch("/api/transcribe", {
    method: "POST",
    body: formData,
  });

  const payload = (await response.json()) as TranscriptionRoutePayload;

  if (!response.ok || !payload.ok) {
    throw new Error(payload.data.error ?? "Transcription request failed.");
  }

  return payload.data;
}
