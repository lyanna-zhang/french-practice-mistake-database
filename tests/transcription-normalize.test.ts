import { describe, expect, it } from "vitest";

import { normalizeBridgePayload } from "@/services/transcription/server/normalize";

describe("normalizeBridgePayload", () => {
  it("normalizes bridge payload into app shape", () => {
    const result = normalizeBridgePayload(
      {
        text: "Bonjour tout le monde.",
        engine: "trnscrb/faster-whisper",
        durationMs: 1234,
        segments: [{ start: 0, end: 1.2, text: "Bonjour tout le monde.", speaker: null }],
      },
      "trnscrb-bridge",
    );

    expect(result).toMatchObject({
      text: "Bonjour tout le monde.",
      engine: "trnscrb/faster-whisper",
      mode: "trnscrb-bridge",
      fallbackUsed: false,
      durationMs: 1234,
    });
    expect(result.segments).toHaveLength(1);
  });
});
