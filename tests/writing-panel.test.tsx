import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { resetCurrentPracticeStore } from "@/lib/stores/current-practice-store";
import { WritingPanel } from "@/components/practice/writing-panel";

describe("WritingPanel", () => {
  beforeEach(() => {
    resetCurrentPracticeStore();
  });

  it("renders returned corrections after submit", async () => {
    const user = userEvent.setup();

    render(
      <WritingPanel
        service={
          {
            runWritingPractice: vi.fn(async () => {
              const corrections = [
                {
                  id: "correction-1",
                  sourceType: "writing",
                  sessionId: "session-1",
                  sentenceIndex: 0,
                  originalSentence: "Bonjour.",
                  correctedSentence: "Bonjour.",
                  betterExpression: "Bonjour à tous.",
                  shortExplanation: "Greeting phrasing.",
                  primaryErrorType: "register",
                  errorTypes: ["register"],
                  confidence: 0.8,
                  diffs: [],
                  inlineNotes: [
                    {
                      id: "note-1",
                      kind: "insert",
                      to: "à tous",
                      label: "plus naturel",
                    },
                  ],
                  usefulExpressions: ["bonjour à tous"],
                  createdAt: "2026-03-21T10:00:00.000Z",
                },
              ];

              return {
                session: {
                  id: "session-1",
                  type: "writing",
                  originalText: "Bonjour.",
                  createdAt: "2026-03-21T10:00:00.000Z",
                  updatedAt: "2026-03-21T10:00:00.000Z",
                },
                corrections,
                correctionMeta: {
                  corrections,
                  status: "completed",
                  mode: "gemini",
                  fallbackUsed: false,
                },
              };
            }),
          } as never
        }
      />,
    );

    const textarea = screen.getByPlaceholderText(
      "Write your answer in French here. Try to answer the prompt clearly and naturally.",
    );
    await user.clear(textarea);
    await user.type(textarea, "Bonjour.");
    await user.click(screen.getByRole("button", { name: "Check my answer" }));

    expect(await screen.findByText("Latest feedback")).toBeInTheDocument();
    expect(screen.getByLabelText("Sentence can sound more natural")).toBeInTheDocument();
    expect(screen.getByText("bonjour à tous")).toBeInTheDocument();
  });
});
