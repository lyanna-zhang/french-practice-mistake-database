"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { LoaderCircle, PencilLine } from "lucide-react";
import { toast } from "sonner";

import { CorrectionList } from "@/components/practice/correction-list";
import { ReviewItemsCard } from "@/components/practice/review-items-card";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBanner } from "@/components/shared/status-banner";
import { useCurrentPracticeStore } from "@/lib/stores/current-practice-store";
import { sessionService, type SessionService } from "@/services/session/session-service";
import { storageService } from "@/services/storage/storage-service";
import type { PracticePrompt } from "@/types/practice";

export function WritingPanel({
  service = sessionService,
  initialText,
  taskPrompt,
  title = "Draft in French",
  description = "",
  submitLabel = "Check my answer",
  sourceLabel = "Latest feedback",
  emptyTitle = "Corrections will appear here",
  emptyDescription = "Submit to review the edits.",
  autoFocus = false,
  onStartNewPractice,
}: {
  service?: SessionService;
  initialText?: string;
  taskPrompt?: PracticePrompt;
  title?: string;
  description?: string;
  submitLabel?: string;
  sourceLabel?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  autoFocus?: boolean;
  onStartNewPractice?: () => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const text = useCurrentPracticeStore((state) => state.writingText);
  const session = useCurrentPracticeStore((state) => state.session);
  const corrections = useCurrentPracticeStore((state) => state.corrections);
  const reviewItems = useCurrentPracticeStore((state) => state.reviewItems);
  const correctionMeta = useCurrentPracticeStore((state) => state.correctionMeta);
  const setWritingText = useCurrentPracticeStore((state) => state.setWritingText);
  const setReviewItems = useCurrentPracticeStore((state) => state.setReviewItems);
  const storeWritingResult = useCurrentPracticeStore((state) => state.storeWritingResult);
  const storeRetryResult = useCurrentPracticeStore((state) => state.storeRetryResult);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;

  useEffect(() => {
    if (typeof initialText === "string" && !text) {
      setWritingText(initialText);
    }
  }, [initialText, setWritingText, text]);

  useEffect(() => {
    if (autoFocus && !session && corrections.length === 0 && !correctionMeta) {
      textareaRef.current?.focus();
    }
  }, [autoFocus, correctionMeta, corrections.length, session]);

  useEffect(() => {
    if (!session && corrections.length === 0 && !correctionMeta) {
      setError(null);
      setIsRetrying(false);
      setReviewItems([]);
    }
  }, [correctionMeta, corrections.length, session, setReviewItems]);

  useEffect(() => {
    if (!session || correctionMeta?.status !== "completed" || corrections.length === 0) {
      return;
    }

    const sessionId = session.id;
    let cancelled = false;

    async function loadReviewItems() {
      try {
        const items = await storageService.getSessionReviewItems(sessionId);
        if (!cancelled) {
          setReviewItems(items);
        }
      } catch {
        if (!cancelled && reviewItems.length === 0) {
          setReviewItems([]);
        }
      }
    }

    if (reviewItems.length === 0) {
      void loadReviewItems();
    }

    return () => {
      cancelled = true;
    };
  }, [correctionMeta?.status, corrections.length, reviewItems.length, session, setReviewItems]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!text.trim()) {
      const message = "Write your answer in French before checking it.";
      setError(message);
      toast.error(message);
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const result = await service.runWritingPractice({ text });
      const reviewItems = await storageService.getSessionReviewItems(result.session.id);
      storeWritingResult({
        prompt: taskPrompt ?? null,
        text,
        session: result.session,
        corrections: result.corrections,
        correctionMeta: result.correctionMeta,
      });
      setReviewItems(reviewItems);
      toast.success(
        result.correctionMeta.status === "completed"
          ? "Writing session saved locally."
          : "Saved locally. Gemini correction can be retried.",
      );
    } catch (submissionError) {
      const message =
        submissionError instanceof Error
          ? submissionError.message
          : "Something went wrong while processing this writing session.";
      setError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRetryCorrection() {
    if (!session) {
      return;
    }

    setIsRetrying(true);
    setError(null);

    try {
      const result = await service.retrySessionCorrection(session.id);
      const reviewItems =
        result.correctionMeta.status === "completed"
          ? await storageService.getSessionReviewItems(session.id)
          : [];
      storeRetryResult({
        corrections: result.corrections,
        correctionMeta: result.correctionMeta,
      });
      setReviewItems(reviewItems);

      if (result.correctionMeta.status === "completed") {
        toast.success("Gemini correction completed.");
      } else {
        toast.error(result.correctionMeta.error ?? "Gemini correction is still unavailable.");
      }
    } catch (retryError) {
      const message =
        retryError instanceof Error
          ? retryError.message
          : "The correction retry could not be completed.";
      setError(message);
      toast.error(message);
    } finally {
      setIsRetrying(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionCard className="space-y-6">
        <div>
          <p className="workspace-kicker">Writing</p>
          <h2 className="mt-1 text-[1.35rem] font-semibold text-foreground">{title}</h2>
          {description ? (
            <p className="mt-2 max-w-3xl text-[15px] leading-7 text-text-secondary">
              {description}
            </p>
          ) : null}
        </div>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <label className="block rounded-2xl border border-rule bg-surface-subtle/55 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="block text-sm font-semibold text-foreground">
                  Your answer in French
                </span>
                {taskPrompt?.suggestedLength ? (
                  <span className="mt-1 block text-sm text-text-secondary">
                    {taskPrompt.suggestedLength}
                  </span>
                ) : null}
              </div>
              <span className="workspace-pill px-3 py-1 text-sm font-medium tabular-nums">
                {wordCount}
              </span>
            </div>
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(event) => setWritingText(event.target.value)}
              rows={10}
              className="workspace-field mt-4 min-h-72 resize-y px-4 py-4 text-[15px] leading-8 outline-none transition"
              placeholder="Write your answer in French here. Try to answer the prompt clearly and naturally."
            />
          </label>

          {error ? (
            <StatusBanner
              tone="danger"
              title="Writing flow failed"
              description={error}
            />
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              disabled={isSubmitting}
              className="workspace-button-primary inline-flex min-h-11 items-center gap-2 px-4 py-2.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <PencilLine className="h-4 w-4" />
              )}
              {submitLabel}
            </button>
          </div>
        </form>
      </SectionCard>

      {correctionMeta?.status === "failed" ? (
        <SectionCard className="space-y-4">
          <StatusBanner
            tone="warning"
            title="Gemini correction failed"
            description={
              correctionMeta.error ??
              "This answer was saved locally without corrections. Retry Gemini when the service is available again."
            }
          />
          <div className="flex flex-wrap items-center justify-end gap-3">
            {onStartNewPractice ? (
              <button
                type="button"
                onClick={onStartNewPractice}
                className="workspace-button-secondary inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium"
              >
                Start New Practice
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleRetryCorrection}
              disabled={isRetrying}
              className="workspace-button-secondary inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isRetrying ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
              Retry correction
            </button>
          </div>
        </SectionCard>
      ) : corrections.length > 0 ? (
        <div className="space-y-4">
          <CorrectionList
            corrections={corrections}
            sourceLabel={sourceLabel}
          />
          <ReviewItemsCard />
          <div className="flex flex-wrap items-center justify-end gap-3">
            {onStartNewPractice ? (
              <button
                type="button"
                onClick={onStartNewPractice}
                className="workspace-button-secondary inline-flex min-h-10 min-w-[180px] items-center justify-center gap-2 whitespace-nowrap px-4 py-2 text-sm font-medium"
              >
                Start New Practice
              </button>
            ) : null}
            <Link
              href="/review"
              className="workspace-button-secondary inline-flex min-h-10 min-w-[180px] items-center justify-center gap-2 whitespace-nowrap px-4 py-2 text-sm font-medium"
            >
              Go to Review
            </Link>
          </div>
        </div>
      ) : (
        <EmptyState
          icon={PencilLine}
          title={emptyTitle}
          description={emptyDescription}
        />
      )}
    </div>
  );
}
