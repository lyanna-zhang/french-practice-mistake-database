import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PracticeWorkspace } from "@/components/practice/practice-workspace";
import { practicePrompts } from "@/lib/practice-prompts";
import { resetCurrentPracticeStore } from "@/lib/stores/current-practice-store";

const { mockSessionService, replace } = vi.hoisted(() => ({
  replace: vi.fn(),
  mockSessionService: {
    runWritingPractice: vi.fn(),
    runSpeakingPractice: vi.fn(),
    retrySessionCorrection: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/",
}));

vi.mock("@/services/session/session-service", () => ({
  sessionService: mockSessionService,
}));

describe("PracticeWorkspace continuity", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    resetCurrentPracticeStore();
    sessionStorage.clear();
    replace.mockReset();
    mockSessionService.runWritingPractice.mockReset();
    mockSessionService.runSpeakingPractice.mockReset();
    mockSessionService.retrySessionCorrection.mockReset();
  });

  it("renders a blank speaking round without entering a reset loop", () => {
    const prompt = practicePrompts[0]!;

    render(<PracticeWorkspace initialMode="speaking" initialPrompt={prompt} />);

    expect(screen.getByText(prompt.title)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start recording" })).toBeInTheDocument();
    expect(screen.getByText("No transcript yet")).toBeInTheDocument();
  });

  it("restores the current round after remount and ignores a new route mode", async () => {
    const user = userEvent.setup();
    const promptA = practicePrompts[0]!;
    const promptB = practicePrompts[1]!;

    mockSessionService.runWritingPractice.mockResolvedValue({
      session: {
        id: "session-1",
        type: "writing",
        originalText: "Bonjour.",
        createdAt: "2026-03-21T10:00:00.000Z",
        updatedAt: "2026-03-21T10:00:00.000Z",
      },
      corrections: [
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
      ],
      correctionMeta: {
        corrections: [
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
        ],
        status: "completed",
        mode: "gemini",
        fallbackUsed: false,
      },
    });

    const firstRender = render(
      <PracticeWorkspace initialMode="writing" initialPrompt={promptA} />,
    );

    const textarea = screen.getByPlaceholderText(
      "Write your answer in French here. Try to answer the prompt clearly and naturally.",
    );
    await user.type(textarea, "Bonjour.");
    await user.click(screen.getByRole("button", { name: "Check" }));

    expect(await screen.findByText("Feedback")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start New Practice" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to Review" })).toBeInTheDocument();
    expect(screen.getByText(promptA.title)).toBeInTheDocument();
    expect(screen.getByText("bonjour à tous")).toBeInTheDocument();

    firstRender.unmount();

    render(<PracticeWorkspace initialMode="speaking" initialPrompt={promptB} />);

    expect(screen.getByText(promptA.title)).toBeInTheDocument();
    expect(screen.queryByText(promptB.title)).not.toBeInTheDocument();
    expect(
      screen.getByDisplayValue("Bonjour."),
    ).toBeInTheDocument();
    expect(screen.getByText("bonjour à tous")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start New Practice" })).toBeInTheDocument();
  });

  it("starts a fresh round only when Start New Practice is clicked", async () => {
    const user = userEvent.setup();
    const promptA = practicePrompts[0]!;
    const promptB = practicePrompts[1]!;

    mockSessionService.runWritingPractice.mockResolvedValue({
      session: {
        id: "session-2",
        type: "writing",
        originalText: "Salut.",
        createdAt: "2026-03-22T10:00:00.000Z",
        updatedAt: "2026-03-22T10:00:00.000Z",
      },
      corrections: [
        {
          id: "correction-2",
          sourceType: "writing",
          sessionId: "session-2",
          sentenceIndex: 0,
          originalSentence: "Salut.",
          correctedSentence: "Salut.",
          betterExpression: "Salut à tous.",
          shortExplanation: "Greeting phrasing.",
          primaryErrorType: "register",
          errorTypes: ["register"],
          confidence: 0.82,
          diffs: [],
          inlineNotes: [],
          usefulExpressions: ["salut à tous"],
          createdAt: "2026-03-22T10:00:00.000Z",
        },
      ],
      correctionMeta: {
        corrections: [
          {
            id: "correction-2",
            sourceType: "writing",
            sessionId: "session-2",
            sentenceIndex: 0,
            originalSentence: "Salut.",
            correctedSentence: "Salut.",
            betterExpression: "Salut à tous.",
            shortExplanation: "Greeting phrasing.",
            primaryErrorType: "register",
            errorTypes: ["register"],
            confidence: 0.82,
            diffs: [],
            inlineNotes: [],
            usefulExpressions: ["salut à tous"],
            createdAt: "2026-03-22T10:00:00.000Z",
          },
        ],
        status: "completed",
        mode: "gemini",
        fallbackUsed: false,
      },
    });

    render(<PracticeWorkspace initialMode="writing" initialPrompt={promptA} />);

    const textarea = screen.getByPlaceholderText(
      "Write your answer in French here. Try to answer the prompt clearly and naturally.",
    );
    await user.type(textarea, "Salut.");
    await user.click(screen.getByRole("button", { name: "Check" }));

    expect(await screen.findByText("salut à tous")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Start New Practice" }));

    expect(screen.getByText(promptB.title)).toBeInTheDocument();
    expect(screen.queryByText("salut à tous")).not.toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(
        "Write your answer in French here. Try to answer the prompt clearly and naturally.",
      ),
    ).toHaveValue("");
  });

  it("restores a failed correction state after remount", async () => {
    const user = userEvent.setup();
    const promptA = practicePrompts[0]!;
    const promptB = practicePrompts[2]!;

    mockSessionService.runWritingPractice.mockResolvedValue({
      session: {
        id: "session-3",
        type: "writing",
        originalText: "Bonsoir.",
        createdAt: "2026-03-23T10:00:00.000Z",
        updatedAt: "2026-03-23T10:00:00.000Z",
      },
      corrections: [],
      correctionMeta: {
        corrections: [],
        status: "failed",
        mode: "gemini",
        fallbackUsed: false,
        error: "Retry later.",
      },
    });

    const firstRender = render(
      <PracticeWorkspace initialMode="writing" initialPrompt={promptA} />,
    );

    const textarea = screen.getByPlaceholderText(
      "Write your answer in French here. Try to answer the prompt clearly and naturally.",
    );
    await user.type(textarea, "Bonsoir.");
    await user.click(screen.getByRole("button", { name: "Check" }));

    expect(await screen.findByText("Gemini correction failed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry correction" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start New Practice" })).toBeInTheDocument();

    firstRender.unmount();

    render(<PracticeWorkspace initialMode="speaking" initialPrompt={promptB} />);

    expect(screen.getByText(promptA.title)).toBeInTheDocument();
    expect(screen.queryByText(promptB.title)).not.toBeInTheDocument();
    expect(screen.getByDisplayValue("Bonsoir.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry correction" })).toBeInTheDocument();
  });
});
