"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { storageService } from "@/services/storage/storage-service";
import {
  MISTAKE_CATEGORIES,
  type ReviewCardRecord,
  type ReviewCategoryFilter,
} from "@/types/database";

function PromptSentence({
  sentence,
  wrongText,
}: {
  sentence: string;
  wrongText: string;
}) {
  const index = sentence.indexOf(wrongText);

  if (index < 0 || !wrongText) {
    return (
      <p className="text-[1.7rem] font-semibold leading-10 tracking-tight text-foreground sm:text-[1.95rem]">
        {sentence}
      </p>
    );
  }

  const before = sentence.slice(0, index);
  const after = sentence.slice(index + wrongText.length);

  return (
    <p className="text-[1.7rem] font-semibold leading-10 tracking-tight text-foreground sm:text-[1.95rem]">
      {before}
      <span className="underline decoration-2 underline-offset-4">{wrongText}</span>
      {after}
    </p>
  );
}

export function ReviewWorkspace() {
  const [selectedCategory, setSelectedCategory] = useState<ReviewCategoryFilter>("All");
  const [showAnswer, setShowAnswer] = useState(false);
  const [isSaving, setIsSaving] = useState<"correct" | "wrong" | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentCardId, setCurrentCardId] = useState<string | null>(null);
  const [database, setDatabase] = useState<
    Awaited<ReturnType<typeof storageService.loadDatabase>> | null
  >(null);
  const [reviewPool, setReviewPool] = useState<ReviewCardRecord[]>([]);
  const [activePool, setActivePool] = useState<ReviewCardRecord[]>([]);

  const currentCard = useMemo(() => {
    if (reviewPool.length === 0) {
      return null;
    }

    if (currentCardId === null) {
      return reviewPool[0] ?? null;
    }

    return reviewPool.find((card) => card.id === currentCardId) ?? reviewPool[0] ?? null;
  }, [currentCardId, reviewPool]);
  const totalMistakes = database?.mistakes.length ?? 0;
  const currentPosition = useMemo(() => {
    if (!currentCard) {
      return 0;
    }

    const index = reviewPool.findIndex((card) => card.id === currentCard.id);
    return index >= 0 ? index + 1 : 0;
  }, [currentCard, reviewPool]);

  useEffect(() => {
    setShowAnswer(false);
    setError(null);
  }, [selectedCategory, currentCard?.id]);

  useEffect(() => {
    if (reviewPool.length === 0) {
      setCurrentCardId(null);
      return;
    }

    if (
      currentCardId === null ||
      !reviewPool.some((card) => card.id === currentCardId)
    ) {
      setCurrentCardId(reviewPool[0]?.id ?? null);
    }
  }, [currentCardId, reviewPool]);

  useEffect(() => {
    let cancelled = false;

    async function loadReviewState() {
      setIsLoading(true);

      try {
        const [nextDatabase, nextReviewPool, nextActivePool] = await Promise.all([
          storageService.loadDatabase(),
          storageService.getReviewPool(selectedCategory),
          storageService.getReviewPool("All"),
        ]);

        if (cancelled) {
          return;
        }

        setDatabase(nextDatabase);
        setReviewPool(nextReviewPool);
        setActivePool(nextActivePool);
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "The review deck could not be loaded.",
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadReviewState();

    return () => {
      cancelled = true;
    };
  }, [selectedCategory]);

  async function handleReview(outcome: "correct" | "wrong") {
    if (!currentCard) {
      return;
    }

    const currentIndex = reviewPool.findIndex((card) => card.id === currentCard.id);
    setIsSaving(outcome);
    setError(null);

    try {
      await storageService.recordReviewCardResult(currentCard.id, outcome);
      const [nextDatabase, nextReviewPool, nextActivePool] = await Promise.all([
        storageService.loadDatabase(),
        storageService.getReviewPool(selectedCategory),
        storageService.getReviewPool("All"),
      ]);
      setDatabase(nextDatabase);
      setReviewPool(nextReviewPool);
      setActivePool(nextActivePool);
      setShowAnswer(false);

      if (nextReviewPool.length === 0) {
        setCurrentCardId(null);
        return;
      }

      const sameCardIndex = nextReviewPool.findIndex((card) => card.id === currentCard.id);

      if (sameCardIndex === -1) {
        const fallbackIndex =
          currentIndex >= 0 && currentIndex < nextReviewPool.length ? currentIndex : 0;
        setCurrentCardId(nextReviewPool[fallbackIndex]?.id ?? null);
        return;
      }

      if (nextReviewPool.length === 1) {
        setCurrentCardId(nextReviewPool[0]?.id ?? null);
        return;
      }

      const nextIndex =
        sameCardIndex === nextReviewPool.length - 1 ? 0 : sameCardIndex + 1;
      setCurrentCardId(nextReviewPool[nextIndex]?.id ?? null);
    } catch (reviewError) {
      setError(
        reviewError instanceof Error
          ? reviewError.message
          : "The review result could not be saved.",
      );
    } finally {
      setIsSaving(null);
    }
  }

  if (isLoading) {
    return <div className="text-sm text-muted">Loading local review deck…</div>;
  }

  if (!database) {
    return <div className="text-sm text-danger">{error ?? "The review deck could not be loaded."}</div>;
  }

  if (totalMistakes === 0) {
    return (
      <EmptyState
        icon={RotateCcw}
        title="No mistakes saved yet"
        description="Finish a practice run first. Real mistakes from your local database will appear here for review."
      />
    );
  }

  if (activePool.length === 0) {
    return (
      <div className="space-y-8">
        <PageHeader
          eyebrow="Review"
          title="You have reviewed all available cards."
          description="Go practice to generate new mistakes, then come back here for the next review round."
        />

        <SectionCard className="space-y-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 text-accent" />
            <div>
              <p className="text-base font-semibold text-foreground">
                All active review cards are cleared.
              </p>
              <p className="mt-2 text-sm leading-7 text-muted">
                Mastered mistakes stay in the database for future statistics and the upcoming
                  Mistakes page, but they no longer enter the review pool.
              </p>
            </div>
          </div>
        </SectionCard>
      </div>
    );
  }

  if (reviewPool.length === 0) {
    return (
      <div className="space-y-8">
        <PageHeader
          eyebrow="Review"
          title="You have mastered all mistakes in this category."
          description="Switch back to All or choose another category to continue reviewing."
        />

        <SectionCard className="space-y-4">
          <label className="block text-sm font-medium text-foreground" htmlFor="review-category">
            Category
          </label>
          <select
            id="review-category"
            value={selectedCategory}
            onChange={(event) => setSelectedCategory(event.target.value as ReviewCategoryFilter)}
            className="w-full rounded-2xl border border-border bg-background px-4 py-3 text-sm text-foreground"
          >
            <option value="All">All categories</option>
            {MISTAKE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>

          <p className="text-sm text-muted">
            There are no active review cards in this category right now.
          </p>
        </SectionCard>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Review"
        title="Review one mistake at a time."
        description="Read the sentence, reveal the correction, self-check, and move through the active deck without extra visual noise."
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <SectionCard className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-4">
            <div>
              <p className="workspace-kicker">Current card</p>
              <h2 className="mt-1 text-lg font-semibold text-foreground">
                Prompt and correction
              </h2>
            </div>
            <div className="workspace-pill px-3 py-1.5 text-sm font-medium tabular-nums">
              {currentPosition} / {reviewPool.length}
            </div>
          </div>

          {currentCard ? (
            <div className="space-y-5">
              <div className="rounded-2xl border border-rule bg-surface-subtle/55 px-5 py-5 sm:px-6">
                <p className="workspace-kicker">Sentence</p>
                <div className="mt-3">
                  <PromptSentence
                    sentence={currentCard.prompt_sentence}
                    wrongText={currentCard.wrong_text}
                  />
                </div>
                <p className="mt-4 text-sm leading-6 text-text-secondary">
                  Replace the underlined part before revealing the answer.
                </p>
              </div>

              {showAnswer ? (
                <div className="space-y-5 rounded-2xl border border-rule bg-surface px-5 py-5">
                  <div>
                    <p className="workspace-kicker">Correct answer</p>
                    <p className="mt-2 text-[1.4rem] font-semibold text-foreground">
                      {currentCard.correct_text}
                    </p>
                  </div>

                  <div>
                    <p className="workspace-kicker">Correct sentence</p>
                    <p className="mt-2 text-[15px] leading-8 text-foreground">
                      {currentCard.full_corrected_sentence}
                    </p>
                  </div>

                  {currentCard.grammar_note ? (
                    <div>
                      <p className="workspace-kicker">Grammar tip</p>
                      <p className="mt-2 text-[15px] leading-7 text-text-secondary">
                        {currentCard.grammar_note}
                      </p>
                    </div>
                  ) : null}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAnswer(true)}
                  className="workspace-button-secondary inline-flex min-h-10 w-fit items-center px-4 py-2 text-sm font-medium"
                >
                  Show answer
                </button>
              )}

              {showAnswer ? (
                <div className="space-y-4 border-t border-rule pt-4">
                  <p className="text-sm font-medium text-foreground">Did you get it correct?</p>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => handleReview("correct")}
                      disabled={isSaving !== null}
                      className="workspace-button-primary inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {isSaving === "correct" ? "Saving..." : "I was correct"}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleReview("wrong")}
                      disabled={isSaving !== null}
                      className="workspace-button-secondary inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <XCircle className="h-4 w-4" />
                      {isSaving === "wrong" ? "Saving..." : "I was wrong"}
                    </button>
                  </div>
                </div>
              ) : null}

              {error ? <p className="text-sm text-danger">{error}</p> : null}
            </div>
          ) : null}
        </SectionCard>

        <aside className="space-y-4">
          <SectionCard className="space-y-4">
            <div>
              <p className="workspace-kicker">Deck</p>
              <h2 className="mt-1 text-base font-semibold text-foreground">
                Filter and queue state
              </h2>
            </div>

            <label className="block text-sm font-medium text-foreground" htmlFor="review-category">
              Category
            </label>
            <select
              id="review-category"
              value={selectedCategory}
              onChange={(event) => setSelectedCategory(event.target.value as ReviewCategoryFilter)}
              className="workspace-field px-3 py-2.5 text-sm outline-none"
            >
              <option value="All">All categories</option>
              {MISTAKE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>

            <dl className="space-y-3 border-t border-rule pt-4 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-foreground">Cards in view</dt>
                <dd className="tabular-nums text-text-secondary">{reviewPool.length}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-foreground">Active deck</dt>
                <dd className="tabular-nums text-text-secondary">{activePool.length}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-foreground">Saved mistakes</dt>
                <dd className="tabular-nums text-text-secondary">{totalMistakes}</dd>
              </div>
            </dl>
          </SectionCard>

          <SectionCard className="space-y-3">
            <p className="workspace-kicker">Method</p>
            <p className="text-sm leading-6 text-text-secondary">
              Keep the focus narrow: read the sentence, say the correction mentally, reveal the
              answer, then mark yourself honestly.
            </p>
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}
