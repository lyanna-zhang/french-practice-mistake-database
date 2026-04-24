import { describe, expect, it } from "vitest";

import { createTokenDiff } from "@/lib/token-diff";

describe("createTokenDiff", () => {
  it("groups replacement edits for inline learning feedback", () => {
    const result = createTokenDiff("je va au cinema", "je vais au cinema");

    expect(result.revisionSegments).toEqual([
      { type: "equal", from: ["je"], to: ["je"] },
      { type: "replace", from: ["va"], to: ["vais"] },
      { type: "equal", from: ["au", "cinema"], to: ["au", "cinema"] },
    ]);
  });

  it("keeps insertions and deletions visible as separate edit groups", () => {
    const inserted = createTokenDiff("je suis fatigue", "je suis tres fatigue");
    const deleted = createTokenDiff("je suis tres fatigue", "je suis fatigue");

    expect(inserted.revisionSegments).toEqual([
      { type: "equal", from: ["je", "suis"], to: ["je", "suis"] },
      { type: "insert", from: [], to: ["tres"] },
      { type: "equal", from: ["fatigue"], to: ["fatigue"] },
    ]);

    expect(deleted.revisionSegments).toEqual([
      { type: "equal", from: ["je", "suis"], to: ["je", "suis"] },
      { type: "delete", from: ["tres"], to: [] },
      { type: "equal", from: ["fatigue"], to: ["fatigue"] },
    ]);
  });

  it("ignores apostrophe and punctuation-only typography differences", () => {
    const apostrophe = createTokenDiff("J’habite à Paris", "J'habite à Paris");
    const punctuation = createTokenDiff("Bonjour", "Bonjour.");

    expect(apostrophe.revisionSegments).toEqual([
      { type: "equal", from: ["J’habite", "à", "Paris"], to: ["J’habite", "à", "Paris"] },
    ]);
    expect(punctuation.revisionSegments).toEqual([
      { type: "equal", from: ["Bonjour"], to: ["Bonjour"] },
    ]);
  });

  it("keeps real edits even when apostrophe variants are mixed in", () => {
    const result = createTokenDiff("J’habite à Paris", "J'habite dans Paris");

    expect(result.revisionSegments).toEqual([
      { type: "equal", from: ["J’habite"], to: ["J’habite"] },
      { type: "replace", from: ["à"], to: ["dans"] },
      { type: "equal", from: ["Paris"], to: ["Paris"] },
    ]);
  });
});
