"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { LoaderCircle, Mic2, Square, WandSparkles } from "lucide-react";
import { toast } from "sonner";

import { CorrectionList } from "@/components/practice/correction-list";
import { ReviewItemsCard } from "@/components/practice/review-items-card";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBanner } from "@/components/shared/status-banner";
import { useAudioRecorder } from "@/lib/hooks/use-audio-recorder";
import { useCurrentPracticeStore } from "@/lib/stores/current-practice-store";
import { storageService } from "@/services/storage/storage-service";
import { sessionService } from "@/services/session/session-service";
import type { PracticePrompt } from "@/types/practice";

export function SpeakingPanel({
  taskPrompt,
  title = "Record and review",
  description = "",
  transcriptTitle = "Transcribed text",
  sourceLabel = "Latest feedback",
  emptyTitle = "Transcript preview waits here",
  emptyDescription = "Record to see the transcript and edits.",
  autoFocusStart = false,
  statusNote,
  onStartNewPractice,
}: {
  taskPrompt?: PracticePrompt;
  title?: string;
  description?: string;
  transcriptTitle?: string;
  sourceLabel?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  autoFocusStart?: boolean;
  statusNote?: string;
  onStartNewPractice?: () => void;
}) {
  const settings = useLiveQuery(() => storageService.getSettings(), []);
  const recorder = useAudioRecorder();
  const startButtonRef = useRef<HTMLButtonElement | null>(null);
  const session = useCurrentPracticeStore((state) => state.session);
  const transcript = useCurrentPracticeStore((state) => state.transcript);
  const corrections = useCurrentPracticeStore((state) => state.corrections);
  const reviewItems = useCurrentPracticeStore((state) => state.reviewItems);
  const correctionMeta = useCurrentPracticeStore((state) => state.correctionMeta);
  const setReviewItems = useCurrentPracticeStore((state) => state.setReviewItems);
  const storeSpeakingResult = useCurrentPracticeStore((state) => state.storeSpeakingResult);
  const storeRetryResult = useCurrentPracticeStore((state) => state.storeRetryResult);
  const [isRetrying, setIsRetrying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorderStatus = recorder.status;
  const recorderError = recorder.error;
  const setRecorderError = recorder.setError;
  const setRecorderStatus = recorder.setStatus;
  const shouldResetPanel =
    !session && !transcript && corrections.length === 0 && !correctionMeta;

  useEffect(() => {
    if (autoFocusStart && settings && recorderStatus === "idle" && shouldResetPanel) {
      startButtonRef.current?.focus();
    }
  }, [autoFocusStart, recorderStatus, settings, shouldResetPanel]);

  useEffect(() => {
    if (shouldResetPanel) {
      if (error) {
        setError(null);
      }
      if (isRetrying) {
        setIsRetrying(false);
      }
      if (reviewItems.length > 0) {
        setReviewItems([]);
      }
      if (recorderError) {
        setRecorderError(null);
      }
      if (recorderStatus !== "idle") {
        setRecorderStatus("idle");
      }
    }
  }, [
    error,
    isRetrying,
    recorderError,
    recorderStatus,
    reviewItems.length,
    setRecorderError,
    setRecorderStatus,
    setReviewItems,
    shouldResetPanel,
  ]);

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

  async function handleStartRecording() {
    try {
      setError(null);
      await recorder.startRecording();
    } catch (startError) {
      const message =
        startError instanceof Error ? startError.message : "Microphone access failed.";
      setRecorderStatus("error");
      setRecorderError(message);
      toast.error(message);
    }
  }

  async function handleStopRecording() {
    if (!settings) {
      return;
    }

    try {
      const { blob, mimeType } = await recorder.stopRecording();
      const result = await sessionService.runSpeakingPractice({
        audioBlob: blob,
        mimeType,
        settings,
      });
      const reviewItems = await storageService.getSessionReviewItems(result.session.id);

      storeSpeakingResult({
        prompt: taskPrompt ?? null,
        session: result.session,
        transcript: result.transcript,
        corrections: result.corrections,
        correctionMeta: result.correctionMeta,
      });
      setReviewItems(reviewItems);
      setError(null);
      setRecorderStatus("idle");
      toast.success(
        result.correctionMeta.status === "completed"
          ? result.transcript.fallbackUsed
            ? "Speaking session completed with mock fallback."
            : "Speaking session transcribed and saved locally."
          : "Transcript saved locally. Gemini correction can be retried.",
      );
    } catch (stopError) {
      const message =
        stopError instanceof Error
          ? stopError.message
          : "Something went wrong while transcribing the recording.";
      setError(message);
      setRecorderStatus("error");
      toast.error(message);
    }
  }

  async function handleRetryCorrection() {
    if (!session) {
      return;
    }

    setIsRetrying(true);
    setError(null);

    try {
      const result = await sessionService.retrySessionCorrection(session.id);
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

  const isRecording = recorderStatus === "recording";
  const isBusy = recorderStatus === "requesting" || recorderStatus === "processing";
  const statusLabel =
    recorderStatus === "recording"
      ? "Recording"
      : recorderStatus === "processing" || recorderStatus === "requesting"
        ? "Processing"
        : recorderStatus === "error"
          ? "Needs attention"
          : "Ready";
  const statusDotClass =
    recorderStatus === "recording"
      ? "bg-danger"
      : recorderStatus === "processing" || recorderStatus === "requesting"
        ? "bg-accent"
        : recorderStatus === "error"
          ? "bg-danger"
          : "bg-success";

  return (
    <div className="space-y-6">
      <SectionCard className="space-y-6">
        <div className="space-y-5">
          <div>
            <p className="workspace-kicker">Speaking</p>
            <h2 className="mt-1 text-[1.35rem] font-semibold text-foreground">{title}</h2>
            {description ? (
              <p className="mt-2 max-w-3xl text-[15px] leading-7 text-text-secondary">
                {description}
              </p>
            ) : null}
          </div>

          <div className="rounded-2xl border border-rule bg-surface-subtle/55 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-foreground">Recording status</p>
                <p className="mt-1 text-sm text-text-secondary">
                  {statusNote ??
                    (settings ? settings.preferredTranscriptionMode : "Loading…")}
                </p>
              </div>
              <span className="workspace-pill px-3 py-1.5 text-sm font-medium">
                <span className={`h-2.5 w-2.5 rounded-full ${statusDotClass}`} />
                {statusLabel}
              </span>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                ref={startButtonRef}
                type="button"
                onClick={handleStartRecording}
                disabled={isRecording || isBusy || !settings}
                className="workspace-button-primary inline-flex min-h-11 items-center gap-2 px-4 py-2.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isBusy && !isRecording ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Mic2 className="h-4 w-4" />
                )}
                {isRecording ? "Recording…" : "Start recording"}
              </button>
              <button
                type="button"
                onClick={handleStopRecording}
                disabled={!isRecording}
                className="workspace-button-secondary inline-flex min-h-11 items-center gap-2 px-4 py-2.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Square className="h-4 w-4" />
                Stop
              </button>
            </div>
          </div>

          {recorderError ? (
            <StatusBanner tone="danger" title="Recorder issue" description={recorderError} />
          ) : null}
          {error ? (
            <StatusBanner tone="danger" title="Speaking flow failed" description={error} />
          ) : null}
          {transcript?.fallbackUsed ? (
            <StatusBanner
              tone="warning"
              title="Mock transcript fallback used"
              description={transcript.error ?? "The primary local transcription path failed, so the speaking flow stayed demoable with mock transcript data."}
            />
          ) : null}
        </div>
      </SectionCard>

      {transcript ? (
        <SectionCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="workspace-kicker">Transcript</p>
              <h2 className="mt-1 text-lg font-semibold text-foreground">{transcriptTitle}</h2>
            </div>
            <span className="workspace-pill px-3 py-1.5 text-sm font-medium">
              {transcript.engine}
            </span>
          </div>
          <div className="rounded-2xl border border-rule bg-surface-subtle/55 px-4 py-4">
            <p className="text-[15px] leading-8 text-foreground">{transcript.text}</p>
          </div>
        </SectionCard>
      ) : (
        <EmptyState
          icon={WandSparkles}
          title={emptyTitle}
          description={emptyDescription}
        />
      )}

      {correctionMeta?.status === "failed" ? (
        <SectionCard className="space-y-4">
          <StatusBanner
            tone="warning"
            title="Gemini correction failed"
            description={
              correctionMeta.error ??
              "This transcript was saved locally without corrections. Retry Gemini when demand settles."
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
      ) : null}
    </div>
  );
}
