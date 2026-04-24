import { describe, expect, it } from "vitest";

import type { MistakeRecord } from "@/types/database";
import {
  filterAndSortMistakes,
  type MistakeSortOption,
} from "@/components/mistakes/mistake-library-helpers";

const mistakes: MistakeRecord[] = [
  {
    id: 1,
    type: "Preposition",
    wrong: "intéressé sur",
    correct: "intéressé par",
    normalized_wrong: "intéressé sur",
    normalized_correct: "intéressé par",
    canonical_pattern: "intéressé + par",
    wrong_sentence: "Je suis intéressé sur ce sujet.",
    correct_sentence: "Je suis intéressé par ce sujet.",
    count: 5,
    last_seen: "2026-03-24",
    last_seen_at: "2026-03-24T08:00:00.000Z",
  },
  {
    id: 2,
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
    last_seen_at: "2026-03-25T07:30:00.000Z",
  },
  {
    id: 3,
    type: "Collocation",
    wrong: "faire une photo",
    correct: "prendre une photo",
    normalized_wrong: "faire une photo",
    normalized_correct: "prendre une photo",
    canonical_pattern: null,
    wrong_sentence: "Je fais une photo.",
    correct_sentence: "Je prends une photo.",
    count: 3,
    last_seen: "2026-03-20",
    last_seen_at: "2026-03-20T17:45:00.000Z",
  },
  {
    id: 4,
    type: "Structure",
    wrong: "il y a beaucoup personnes",
    correct: "il y a beaucoup de personnes",
    normalized_wrong: "il y a beaucoup personnes",
    normalized_correct: "il y a beaucoup de personnes",
    canonical_pattern: null,
    wrong_sentence: "Il y a beaucoup personnes ici.",
    correct_sentence: "Il y a beaucoup de personnes ici.",
    count: 1,
    last_seen: "2026-03-25",
    last_seen_at: "2026-03-25T19:15:00.000Z",
  },
];

function idsFor(sort: MistakeSortOption) {
  return filterAndSortMistakes(mistakes, "All", "", sort).map((mistake) => mistake.id);
}

describe("filterAndSortMistakes", () => {
  it("defaults to count desc behavior", () => {
    expect(idsFor("count-desc")).toEqual([1, 3, 2, 4]);
  });

  it("filters by category", () => {
    expect(
      filterAndSortMistakes(mistakes, "Verb / Tense", "", "count-desc").map(
        (mistake) => mistake.id,
      ),
    ).toEqual([2]);
  });

  it("searches across wrong, correct, and stored sentence variants", () => {
    expect(
      filterAndSortMistakes(mistakes, "All", "prends", "count-desc").map(
        (mistake) => mistake.id,
      ),
    ).toEqual([3]);

    expect(
      filterAndSortMistakes(mistakes, "All", "je vais", "count-desc").map(
        (mistake) => mistake.id,
      ),
    ).toEqual([2]);
  });

  it("sorts by the precise last_seen_at timestamp when requested", () => {
    expect(idsFor("recent-desc")).toEqual([4, 2, 1, 3]);
  });
});
