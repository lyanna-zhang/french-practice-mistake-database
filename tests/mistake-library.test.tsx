import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MistakeLibrary } from "@/components/mistakes/mistake-library";
import { storageService } from "@/services/storage/storage-service";

describe("MistakeLibrary", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps details compact by hiding count and the Last seen label", async () => {
    vi.spyOn(storageService, "getMistakeLibraryItems").mockResolvedValue([
      {
        id: 1,
        type: "Verb / Tense",
        wrong: "je va",
        correct: "je vais",
        normalized_wrong: "je va",
        normalized_correct: "je vais",
        canonical_pattern: null,
        wrong_sentence: "Je va au travail.",
        correct_sentence: "Je vais au travail.",
        count: 2,
        last_seen: "2026-03-25",
        last_seen_at: "2026-03-25T18:30:00.000Z",
        ignored_for_review: false,
      },
    ]);

    render(<MistakeLibrary />);

    expect(await screen.findByText("je va")).toBeInTheDocument();
    expect(screen.getAllByText("Verb / Tense")).toHaveLength(2);
    expect(screen.queryByText("×2")).not.toBeInTheDocument();
    expect(screen.queryByText(/Last seen/i)).not.toBeInTheDocument();
    expect(screen.getByText(/2026/)).toBeInTheDocument();
  });
});
