import type { TranscriptionMode } from "@/types/practice";

type SelectableTranscriptionMode = Extract<TranscriptionMode, "trnscrb-bridge" | "mock">;

export const selectableTranscriptionModes = [
  {
    value: "trnscrb-bridge",
    label: "Local bridge (recommended)",
  },
  {
    value: "mock",
    label: "Mock transcript",
  },
] as const satisfies ReadonlyArray<{
  value: SelectableTranscriptionMode;
  label: string;
}>;

export function isSelectableTranscriptionMode(
  mode: TranscriptionMode,
): mode is SelectableTranscriptionMode {
  return selectableTranscriptionModes.some((option) => option.value === mode);
}

export function getTranscriptionModeOptions(currentMode: TranscriptionMode) {
  if (isSelectableTranscriptionMode(currentMode)) {
    return selectableTranscriptionModes;
  }

  return [
    {
      value: currentMode,
      label:
        currentMode === "local-wrapper-http"
          ? "Legacy local HTTP mode (unsupported in this MVP)"
          : "Legacy cloud mode (unsupported in this MVP)",
      disabled: true,
    },
    ...selectableTranscriptionModes,
  ] as const;
}
