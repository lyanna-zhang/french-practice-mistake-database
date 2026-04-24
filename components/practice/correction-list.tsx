"use client";
import { Fragment } from "react";
import { CircleAlert, CircleCheckBig, Sparkles } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { createTokenDiff, type RevisionSegment } from "@/lib/token-diff";
import { sentenceCountLabel } from "@/lib/utils";
import type { InlineCorrectionNote, SentenceCorrection } from "@/types/practice";

function joinTokens(tokens: string[]) {
  return tokens.join(" ");
}

function fallbackNotes(
  correction: SentenceCorrection,
  segments: RevisionSegment[],
): InlineCorrectionNote[] {
  const changedSegments = segments.filter((segment) => segment.type !== "equal");

  return changedSegments.map((segment, index) => ({
    id: `fallback-${index}`,
    kind: segment.type as InlineCorrectionNote["kind"],
    from: segment.from.join(" ").trim() || undefined,
    to: segment.to.join(" ").trim() || undefined,
    label:
      correction.inlineNotes?.[index]?.label ??
      correction.primaryErrorType.replaceAll("-", " "),
  }));
}

function compactNaturalPhrase(correction: SentenceCorrection) {
  const expressions = correction.usefulExpressions?.filter(Boolean) ?? [];
  return expressions[0] ?? null;
}

function collectEditLabels(notes: InlineCorrectionNote[]) {
  return Array.from(
    new Set(
      notes
        .map((note) => note.label.trim())
        .filter(Boolean),
    ),
  );
}

function getSentenceStatus({
  hasEdits,
  naturalPhrase,
}: {
  hasEdits: boolean;
  naturalPhrase: string | null;
}) {
  if (hasEdits) {
    return {
      icon: CircleAlert,
      tone: "text-danger",
      label: "Corrected",
      description: "Sentence has corrections",
    };
  }

  if (naturalPhrase) {
    return {
      icon: Sparkles,
      tone: "text-accent",
      label: "Refine",
      description: "Sentence can sound more natural",
    };
  }

  return {
    icon: CircleCheckBig,
    tone: "text-success",
    label: "Clean",
    description: "Sentence is correct",
  };
}

function RevisionLine({
  segments,
}: {
  segments: RevisionSegment[];
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2 text-[16px] leading-8 text-foreground">
      {segments.map((segment, index) => {
        return (
          <Fragment
            key={`${segment.type}-${index}-${joinTokens(segment.from)}-${joinTokens(segment.to)}`}
          >
            {segment.type === "equal" ? <span>{joinTokens(segment.from)}</span> : null}

            {segment.type === "delete" ? (
              <span className="inline-flex items-center rounded-sm bg-danger-soft/80 px-1 py-0.5 text-danger line-through decoration-1">
                {joinTokens(segment.from)}
              </span>
            ) : null}

            {segment.type === "insert" ? (
              <span className="inline-flex items-center rounded-sm bg-success-soft px-1 py-0.5 font-medium text-success">
                {joinTokens(segment.to)}
              </span>
            ) : null}

            {segment.type === "replace" ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span className="rounded-sm bg-danger-soft/80 px-1 py-0.5 text-danger line-through decoration-1">
                  {joinTokens(segment.from)}
                </span>
                <span className="text-text-secondary">→</span>
                <span className="rounded-sm bg-success-soft px-1 py-0.5 font-medium text-success">
                  {joinTokens(segment.to)}
                </span>
              </span>
            ) : null}
          </Fragment>
        );
      })}
    </div>
  );
}

export function CorrectionList({
  corrections,
  sourceLabel,
}: {
  corrections: SentenceCorrection[];
  sourceLabel: string;
}) {
  return (
    <SectionCard className="overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-4 py-3 sm:px-5">
        <p className="text-sm font-semibold text-foreground">{sourceLabel}</p>
        <span className="text-sm tabular-nums text-text-secondary">
          {sentenceCountLabel(corrections.length)}
        </span>
      </div>

      <div className="bg-surface">
        {corrections.map((correction, index) => {
          const diff = createTokenDiff(
            correction.originalSentence,
            correction.correctedSentence,
          );
          const notes =
            correction.inlineNotes && correction.inlineNotes.length > 0
              ? correction.inlineNotes
              : fallbackNotes(correction, diff.revisionSegments);
          const naturalPhrase = compactNaturalPhrase(correction);
          const hasEdits = diff.revisionSegments.some((segment) => segment.type !== "equal");
          const status = getSentenceStatus({ hasEdits, naturalPhrase });
          const StatusIcon = status.icon;
          const editLabels = collectEditLabels(notes);

          return (
            <article key={correction.id} className="workspace-table-row px-4 py-3 sm:px-5">
              <div className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 gap-y-1.5">
                <div className="flex flex-col items-center gap-2 pt-0.5">
                  <StatusIcon
                    aria-label={status.description}
                    className={`h-4 w-4 ${status.tone}`}
                  />
                  <span className="text-xs font-medium tabular-nums text-text-secondary">
                    {index + 1}
                  </span>
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {editLabels.length > 0 ? (
                      <span className="workspace-pill px-2 py-0.5 text-[11px] font-medium">
                        {editLabels.join(" · ")}
                      </span>
                    ) : correction.primaryErrorType ? (
                      <span className="workspace-pill px-2 py-0.5 text-[11px] font-medium">
                        {correction.primaryErrorType.replaceAll("-", " ")}
                      </span>
                    ) : null}
                  </div>

                  <div className={editLabels.length > 0 || correction.primaryErrorType ? "mt-1.5" : ""}>
                    <RevisionLine segments={diff.revisionSegments} />
                  </div>

                  {naturalPhrase ? (
                    <p className="mt-1.5 flex items-start gap-2 text-sm leading-6 text-text-secondary">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                      <span>{naturalPhrase}</span>
                    </p>
                  ) : null}
                </div>
              </div>
            </article>
          );
        })}
      </div>

    </SectionCard>
  );
}
