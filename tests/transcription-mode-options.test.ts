import { describe, expect, it } from "vitest";

import {
  getTranscriptionModeOptions,
  isSelectableTranscriptionMode,
} from "@/lib/transcription-mode-options";

describe("transcription mode options", () => {
  it("keeps the launch-safe mode list for supported values", () => {
    expect(getTranscriptionModeOptions("trnscrb-bridge")).toEqual([
      {
        value: "trnscrb-bridge",
        label: "Local bridge (recommended)",
      },
      {
        value: "mock",
        label: "Mock transcript",
      },
    ]);
  });

  it("preserves legacy saved modes without promoting them as normal options", () => {
    expect(getTranscriptionModeOptions("cloud")).toEqual([
      {
        value: "cloud",
        label: "Legacy cloud mode (unsupported in this MVP)",
        disabled: true,
      },
      {
        value: "trnscrb-bridge",
        label: "Local bridge (recommended)",
      },
      {
        value: "mock",
        label: "Mock transcript",
      },
    ]);
  });

  it("recognizes only the two launch-safe modes as selectable", () => {
    expect(isSelectableTranscriptionMode("trnscrb-bridge")).toBe(true);
    expect(isSelectableTranscriptionMode("mock")).toBe(true);
    expect(isSelectableTranscriptionMode("cloud")).toBe(false);
    expect(isSelectableTranscriptionMode("local-wrapper-http")).toBe(false);
  });
});
