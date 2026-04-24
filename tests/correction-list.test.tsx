import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CorrectionList } from "@/components/practice/correction-list";

describe("CorrectionList", () => {
  it("renders a minimal inline correction view", () => {
    render(
      <CorrectionList
        sourceLabel="Latest feedback"
        corrections={[
          {
            id: "correction-1",
            sourceType: "writing",
            sessionId: "session-1",
            sentenceIndex: 0,
            originalSentence: "je va au cinema",
            correctedSentence: "je vais au cinema",
            betterExpression: "Je vais souvent au cinéma.",
            shortExplanation: "Use the correct verb form with je.",
            primaryErrorType: "conjugation",
            errorTypes: ["conjugation"],
            confidence: 0.84,
            diffs: [],
            inlineNotes: [
              {
                id: "note-1",
                kind: "replace",
                from: "va",
                to: "vais",
                label: "verbe",
              },
            ],
            usefulExpressions: ["aller au cinéma", "je vais souvent"],
            createdAt: "2026-03-21T10:00:00.000Z",
          },
        ]}
      />,
    );

    expect(screen.getByText("verbe")).toBeInTheDocument();
    expect(screen.getByLabelText("Sentence has corrections")).toBeInTheDocument();
    expect(screen.getByText("aller au cinéma")).toBeInTheDocument();
    expect(screen.queryByText(/^OK$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/More natural:/)).not.toBeInTheDocument();
  });

  it("treats apostrophe-only differences as no correction", () => {
    render(
      <CorrectionList
        sourceLabel="Latest feedback"
        corrections={[
          {
            id: "correction-2",
            sourceType: "writing",
            sessionId: "session-2",
            sentenceIndex: 0,
            originalSentence: "J’habite à Paris",
            correctedSentence: "J'habite à Paris",
            betterExpression: "J'habite à Paris",
            shortExplanation: "Typographic variant only.",
            primaryErrorType: "spelling",
            errorTypes: ["spelling"],
            confidence: 0.9,
            diffs: [],
            inlineNotes: [],
            createdAt: "2026-03-26T10:00:00.000Z",
          },
        ]}
      />,
    );

    expect(screen.getByLabelText("Sentence is correct")).toBeInTheDocument();
  });
});
