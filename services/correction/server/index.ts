import { mockCorrectionService } from "@/services/correction/mock";
import type {
  CorrectionRequest,
  CorrectionRoutePayload,
} from "@/services/correction/types";
import type { CorrectionMode } from "@/types/practice";

import { correctWithGemini } from "./gemini";

export async function correctWithFallback({
  input,
  preferredMode,
}: {
  input: CorrectionRequest;
  preferredMode: CorrectionMode;
}): Promise<CorrectionRoutePayload["data"]> {
  if (preferredMode === "mock") {
    return {
      corrections: (await mockCorrectionService.correct(input)).corrections,
      status: "completed" as const,
      mode: "mock",
      fallbackUsed: false,
    };
  }

  try {
    const corrections = await correctWithGemini(input);

    return {
      corrections,
      status: "completed" as const,
      mode: "gemini",
      fallbackUsed: false,
    };
  } catch (error) {
    console.error("[correction] Gemini failed", error);

    return {
      corrections: [],
      status: "failed" as const,
      mode: "gemini",
      fallbackUsed: false,
      error:
        error instanceof Error
          ? error.message
          : "Gemini correction failed.",
    };
  }
}
