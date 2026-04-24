import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HistoryPanel } from "@/components/history/history-panel";
import { db } from "@/db/client";
import { createSessionService } from "@/services/session/session-service";
import { storageService } from "@/services/storage/storage-service";

const { mockRetrySessionCorrection, toastError, toastSuccess } = vi.hoisted(() => ({
  mockRetrySessionCorrection: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/services/session/session-service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/session/session-service")>();

  return {
    ...actual,
    sessionService: {
      retrySessionCorrection: mockRetrySessionCorrection,
    },
  };
});

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccess,
    error: toastError,
  },
}));

async function resetDb() {
  await Promise.all(db.tables.map((table) => table.clear()));
}

describe("HistoryPanel", () => {
  beforeEach(async () => {
    await resetDb();
    mockRetrySessionCorrection.mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("lists sessions, filters them, and expands completed feedback", async () => {
    const user = userEvent.setup();

    await storageService.saveSessionWithCorrections(
      {
        id: "history-writing",
        type: "writing",
        originalText: "Je va au bureau.",
        createdAt: "2026-03-30T08:00:00.000Z",
        updatedAt: "2026-03-30T08:00:00.000Z",
      },
      [
        {
          id: "history-writing-correction",
          sourceType: "writing",
          sessionId: "history-writing",
          sentenceIndex: 0,
          originalSentence: "Je va au bureau.",
          correctedSentence: "Je vais au bureau.",
          betterExpression: "Je vais au bureau.",
          shortExplanation: "Use the correct verb form.",
          primaryErrorType: "conjugation",
          errorTypes: ["conjugation"],
          confidence: 0.88,
          diffs: [],
          inlineNotes: [
            {
              id: "history-writing-note",
              kind: "replace",
              from: "va",
              to: "vais",
              label: "verbe",
            },
          ],
          createdAt: "2026-03-30T08:00:00.000Z",
        },
      ],
    );

    await storageService.saveSessionWithCorrections(
      {
        id: "history-speaking",
        type: "speaking",
        originalText: "Je parle avec mes amis.",
        transcriptText: "Je parle avec mes amis.",
        createdAt: "2026-03-31T09:00:00.000Z",
        updatedAt: "2026-03-31T09:00:00.000Z",
      },
      [
        {
          id: "history-speaking-correction",
          sourceType: "speaking",
          sessionId: "history-speaking",
          sentenceIndex: 0,
          originalSentence: "Je parle avec mes amis.",
          correctedSentence: "Je parle avec mes amis.",
          betterExpression: "Je parle avec mes amis.",
          shortExplanation: "Looks good.",
          primaryErrorType: "grammar",
          errorTypes: ["grammar"],
          confidence: 0.98,
          diffs: [],
          createdAt: "2026-03-31T09:00:00.000Z",
        },
      ],
    );

    render(<HistoryPanel />);

    expect(await screen.findByText("speaking practice")).toBeInTheDocument();
    expect(screen.getByText("writing practice")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Writing" }));

    await waitFor(() => {
      expect(screen.getByText("writing practice")).toBeInTheDocument();
      expect(screen.queryByText("speaking practice")).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /writing practice/i }));

    expect(await screen.findByText("What you wrote")).toBeInTheDocument();
    expect(screen.getByText("Saved feedback")).toBeInTheDocument();
    expect(screen.getAllByText("Je va au bureau.").length).toBeGreaterThan(0);
    expect(screen.getByText("verbe")).toBeInTheDocument();
    expect(screen.getByLabelText("Sentence has corrections")).toBeInTheDocument();
  });

  it("shows failed sessions and refreshes the detail after retry", async () => {
    const user = userEvent.setup();

    await storageService.savePendingSessionCorrection(
      {
        id: "history-failed",
        type: "speaking",
        originalText: "Je parle avec eux.",
        transcriptText: "Je parle avec eux.",
        createdAt: "2026-04-01T10:00:00.000Z",
        updatedAt: "2026-04-01T10:00:00.000Z",
      },
      ["Je parle avec eux."],
      {
        correctionMode: "gemini",
        correctionError: "Retry later.",
      },
    );

    const retryService = createSessionService({
      correctionService: {
        correct: vi.fn(async ({ sessionId, sourceType, sentences }) => ({
          corrections: sentences.map((sentence: string, index: number) => ({
            id: `retry-${index}`,
            sourceType,
            sessionId,
            sentenceIndex: index,
            originalSentence: sentence,
            correctedSentence: "Je parle avec eux correctement.",
            betterExpression: "Je parle avec eux correctement.",
            shortExplanation: "Saved after retry.",
            primaryErrorType: "grammar",
            errorTypes: ["grammar"],
            confidence: 0.92,
            diffs: [],
            inlineNotes: [
              {
                id: `retry-note-${index}`,
                kind: "insert",
                to: "correctement",
                label: "expression",
              },
            ],
            createdAt: "2026-04-01T10:00:00.000Z",
          })),
          status: "completed" as const,
          mode: "gemini" as const,
          fallbackUsed: false,
        })),
      },
      storageService,
      transcribeAudio: vi.fn(),
    });

    mockRetrySessionCorrection.mockImplementation((sessionId: string) =>
      retryService.retrySessionCorrection(sessionId),
    );

    render(<HistoryPanel />);

    expect(await screen.findByText("speaking practice")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /speaking practice/i }));

    expect(await screen.findByText("Retry later.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry correction" }));

    await waitFor(() => {
      expect(screen.getByText("Saved feedback")).toBeInTheDocument();
      expect(screen.queryByText("Retry correction")).not.toBeInTheDocument();
    });

    expect(screen.getByText("correctement.")).toBeInTheDocument();
    expect(toastSuccess).toHaveBeenCalledWith("Correction completed.");
  });
});
