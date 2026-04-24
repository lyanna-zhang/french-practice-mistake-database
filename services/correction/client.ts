import { storageService } from "@/services/storage/storage-service";

import type {
  CorrectionExecution,
  CorrectionRequest,
  CorrectionRoutePayload,
  CorrectionService,
} from "./types";

export const appApiCorrectionService: CorrectionService = {
  async correct(input: CorrectionRequest, options) {
    const settings = await storageService.getSettings();

    const response = await fetch("/api/correct", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...input,
        preferredMode: options?.preferredMode ?? settings.preferredCorrectionMode,
      }),
    });

    const payload = (await response.json()) as CorrectionRoutePayload;

    if (!response.ok || !payload.ok) {
      throw new Error(payload.data.error ?? "Unable to generate corrections.");
    }

    return {
      corrections: payload.data.corrections,
      status: payload.data.status,
      mode: payload.data.mode,
      fallbackUsed: payload.data.fallbackUsed,
      error: payload.data.error,
    } satisfies CorrectionExecution;
  },
};
