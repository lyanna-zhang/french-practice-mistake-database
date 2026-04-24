import { describe, expect, it } from "vitest";

import { splitIntoSentences } from "@/lib/sentence-utils";

describe("splitIntoSentences", () => {
  it("splits common French punctuation cleanly", () => {
    expect(
      splitIntoSentences("Bonjour ! Je pratique le français. Est-ce que ça va ?"),
    ).toEqual(["Bonjour !", "Je pratique le français.", "Est-ce que ça va ?"]);
  });

  it("filters blank lines and whitespace", () => {
    expect(splitIntoSentences("Salut.\n\nJe continue ici.   ")).toEqual([
      "Salut.",
      "Je continue ici.",
    ]);
  });
});
