import { normalizeComparisonKey } from "@/lib/text-normalization";

export interface TokenDiffPart {
  text: string;
  status: "equal" | "delete" | "insert";
}

export interface RevisionSegment {
  type: "equal" | "replace" | "delete" | "insert";
  from: string[];
  to: string[];
}

function tokenize(sentence: string) {
  return sentence.trim().split(/\s+/).filter(Boolean);
}

function tokenKey(token: string) {
  return normalizeComparisonKey(token, { stripBoundaryPunctuation: true });
}

export function createTokenDiff(originalSentence: string, correctedSentence: string) {
  const original = tokenize(originalSentence);
  const corrected = tokenize(correctedSentence);
  const dp = Array.from({ length: original.length + 1 }, () =>
    Array<number>(corrected.length + 1).fill(0),
  );

  for (let i = original.length - 1; i >= 0; i -= 1) {
    for (let j = corrected.length - 1; j >= 0; j -= 1) {
      dp[i][j] =
        tokenKey(original[i] ?? "") === tokenKey(corrected[j] ?? "")
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const originalParts: TokenDiffPart[] = [];
  const correctedParts: TokenDiffPart[] = [];
  const editSteps: TokenDiffPart[] = [];

  let i = 0;
  let j = 0;

  while (i < original.length && j < corrected.length) {
    if (tokenKey(original[i] ?? "") === tokenKey(corrected[j] ?? "")) {
      originalParts.push({ text: original[i]!, status: "equal" });
      correctedParts.push({ text: corrected[j]!, status: "equal" });
      editSteps.push({ text: original[i]!, status: "equal" });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      originalParts.push({ text: original[i]!, status: "delete" });
      editSteps.push({ text: original[i]!, status: "delete" });
      i += 1;
    } else {
      correctedParts.push({ text: corrected[j]!, status: "insert" });
      editSteps.push({ text: corrected[j]!, status: "insert" });
      j += 1;
    }
  }

  while (i < original.length) {
    originalParts.push({ text: original[i]!, status: "delete" });
    editSteps.push({ text: original[i]!, status: "delete" });
    i += 1;
  }

  while (j < corrected.length) {
    correctedParts.push({ text: corrected[j]!, status: "insert" });
    editSteps.push({ text: corrected[j]!, status: "insert" });
    j += 1;
  }

  const revisionSegments: RevisionSegment[] = [];
  let cursor = 0;

  while (cursor < editSteps.length) {
    const step = editSteps[cursor]!;

    if (step.status === "equal") {
      const tokens = [step.text];
      cursor += 1;

      while (cursor < editSteps.length && editSteps[cursor]?.status === "equal") {
        tokens.push(editSteps[cursor]!.text);
        cursor += 1;
      }

      revisionSegments.push({ type: "equal", from: tokens, to: tokens });
      continue;
    }

    const deleted: string[] = [];
    const inserted: string[] = [];

    while (cursor < editSteps.length && editSteps[cursor]?.status !== "equal") {
      const current = editSteps[cursor]!;

      if (current.status === "delete") {
        deleted.push(current.text);
      }

      if (current.status === "insert") {
        inserted.push(current.text);
      }

      cursor += 1;
    }

    if (deleted.length > 0 && inserted.length > 0) {
      revisionSegments.push({ type: "replace", from: deleted, to: inserted });
    } else if (deleted.length > 0) {
      revisionSegments.push({ type: "delete", from: deleted, to: [] });
    } else if (inserted.length > 0) {
      revisionSegments.push({ type: "insert", from: [], to: inserted });
    }
  }

  return { originalParts, correctedParts, revisionSegments };
}
