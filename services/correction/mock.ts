import { ensureSentencePunctuation, normalizeSentenceCase } from "@/lib/sentence-utils";
import { createTokenDiff } from "@/lib/token-diff";
import type { ErrorType, InlineCorrectionNote, SentenceCorrection } from "@/types/practice";

import type { CorrectionExecution, CorrectionRequest, CorrectionService } from "./types";

const errorCycle: ErrorType[] = [
  "grammar",
  "agreement",
  "articles",
  "conjugation",
  "word-choice",
  "register",
  "syntax",
  "spelling",
];

function pickPrimaryError(sentence: string, index: number): ErrorType {
  const lower = sentence.toLowerCase();

  if (/\b(le|la|les)\s+[aeiouh]/.test(lower)) {
    return "articles";
  }

  if (/\bje suis allé\b|\bnous a\b|\bils va\b/.test(lower)) {
    return "agreement";
  }

  if (/\btrès bien\b|\bcool\b|\bsuper\b/.test(lower)) {
    return "register";
  }

  if (/\bavoir\b|\bêtre\b/.test(lower)) {
    return "conjugation";
  }

  if (/\bparce que\b/.test(lower)) {
    return "syntax";
  }

  return errorCycle[index % errorCycle.length];
}

function createCorrectedSentence(sentence: string) {
  return normalizeSentenceCase(
    ensureSentencePunctuation(
      sentence
        .replace(/\bca\b/gi, "ça")
        .replace(/\bj['’]ai aller\b/gi, "je suis allé")
        .replace(/\bc['’]est trés\b/gi, "c'est très")
        .replace(/\s+/g, " "),
    ),
  );
}

function createBetterExpression(sentence: string, primaryErrorType: ErrorType) {
  const base = createCorrectedSentence(sentence).replace(/[.!?…]$/, "");

  switch (primaryErrorType) {
    case "register":
      return `${base}, ce qui sonne plus naturel dans une conversation quotidienne.`;
    case "word-choice":
      return `Je dirais plutôt : ${base}, avec un vocabulaire plus idiomatique.`;
    case "articles":
      return `Une version plus fluide serait : ${base}, en ajustant l'article.`;
    default:
      return `Version plus naturelle : ${base}, avec une structure plus idiomatique.`;
  }
}

function createUsefulExpressions(sentence: string, primaryErrorType: ErrorType) {
  switch (primaryErrorType) {
    case "register":
      return ["au quotidien", "plus naturel"];
    case "word-choice":
      return ["je dirais plutôt", "expression plus idiomatique"];
    case "articles":
      return ["attention à l'article", "devant une voyelle"];
    case "conjugation":
      return ["bon auxiliaire", "forme verbale correcte"];
    case "syntax":
      return ["ordre plus naturel", "enchaînement plus fluide"];
    case "agreement":
      return ["bien accorder", "forme correcte"];
    case "spelling":
      return ["accent correct", "orthographe standard"];
    default:
      return ["tournure plus naturelle"];
  }
}

function createExplanation(primaryErrorType: ErrorType) {
  switch (primaryErrorType) {
    case "agreement":
      return "Agreement is tightened so gender or number matches the subject more naturally.";
    case "articles":
      return "The article is adjusted to better fit the following sound and noun phrase.";
    case "conjugation":
      return "The verb form is aligned with standard French tense and auxiliary usage.";
    case "register":
      return "The wording is made a little more natural and less literal for everyday French.";
    case "spelling":
      return "Small spelling or accent details are corrected to match standard written French.";
    case "syntax":
      return "The sentence order is smoothed out so the phrase reads more naturally.";
    case "word-choice":
      return "A more idiomatic word choice is used here to sound closer to native usage.";
    default:
      return "The sentence is adjusted to produce a more grammatical and natural French phrasing.";
  }
}

function grammarTagFor(primaryErrorType: ErrorType) {
  switch (primaryErrorType) {
    case "agreement":
      return "subject-agreement";
    case "articles":
      return "article-selection";
    case "conjugation":
      return "verb-tense";
    case "syntax":
      return "sentence-order";
    default:
      return undefined;
  }
}

function noteLabelFor(primaryErrorType: ErrorType) {
  switch (primaryErrorType) {
    case "agreement":
      return "accord";
    case "articles":
      return "article";
    case "conjugation":
      return "verbe";
    case "register":
      return "plus naturel";
    case "spelling":
      return "orthographe";
    case "syntax":
      return "ordre";
    case "word-choice":
      return "mot";
    default:
      return "grammaire";
  }
}

function createDiffs(originalSentence: string, correctedSentence: string) {
  if (originalSentence === correctedSentence) {
    return [];
  }

  return [
    {
      type: "replace" as const,
      from: originalSentence,
      to: correctedSentence,
    },
  ];
}

function createInlineNotes(
  originalSentence: string,
  correctedSentence: string,
  primaryErrorType: ErrorType,
): InlineCorrectionNote[] {
  const diff = createTokenDiff(originalSentence, correctedSentence);
  const notes = diff.revisionSegments
    .filter((segment) => segment.type !== "equal")
    .map((segment, index) => {
      const from = segment.from.join(" ").trim();
      const to = segment.to.join(" ").trim();

      if (segment.type === "replace") {
        return {
          id: `${index}-replace`,
          kind: "replace" as const,
          from,
          to,
          label: noteLabelFor(primaryErrorType),
        };
      }

      if (segment.type === "insert") {
        return {
          id: `${index}-insert`,
          kind: "insert" as const,
          to,
          label: noteLabelFor(primaryErrorType),
        };
      }

      return {
        id: `${index}-delete`,
        kind: "delete" as const,
        from,
        label: noteLabelFor(primaryErrorType),
      };
    });

  if (notes.length > 0) {
    return notes;
  }

  if (originalSentence === correctedSentence) {
    return [];
  }

  return [
    {
      id: "fallback-replace",
      kind: "replace",
      from: originalSentence,
      to: correctedSentence,
      label: noteLabelFor(primaryErrorType),
    },
  ];
}

function buildCorrections(input: CorrectionRequest): SentenceCorrection[] {
  const createdAt = new Date().toISOString();

  return input.sentences.map((sentence, index) => {
    const primaryErrorType = pickPrimaryError(sentence, index);
    const correctedSentence = createCorrectedSentence(sentence);

    return {
      id: crypto.randomUUID(),
      sourceType: input.sourceType,
      sessionId: input.sessionId,
      sentenceIndex: index,
      originalSentence: sentence,
      correctedSentence,
      betterExpression: createBetterExpression(sentence, primaryErrorType),
      shortExplanation: createExplanation(primaryErrorType),
      primaryErrorType,
      errorTypes: [primaryErrorType],
      grammarTag: grammarTagFor(primaryErrorType),
      confidence: Number((0.72 + (index % 4) * 0.06).toFixed(2)),
      diffs: createDiffs(sentence, correctedSentence),
      inlineNotes: createInlineNotes(sentence, correctedSentence, primaryErrorType),
      usefulExpressions: createUsefulExpressions(sentence, primaryErrorType),
      createdAt,
    };
  });
}

export const mockCorrectionService: CorrectionService = {
  async correct(input) {
    return {
      corrections: buildCorrections(input),
      status: "completed",
      mode: "mock",
      fallbackUsed: false,
    } satisfies CorrectionExecution;
  },
};
