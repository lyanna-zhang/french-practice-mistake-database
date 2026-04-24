"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, LoaderCircle, MessageSquareQuote, Mic2 } from "lucide-react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { formatDateTime, sentenceCountLabel } from "@/lib/utils";
import { sessionService } from "@/services/session/session-service";
import type { SessionSummary } from "@/types/practice";

export function RecentSessions({ sessions }: { sessions: SessionSummary[] | undefined }) {
  const [retryingSessionId, setRetryingSessionId] = useState<string | null>(null);

  async function handleRetry(sessionId: string) {
    setRetryingSessionId(sessionId);

    try {
      const result = await sessionService.retrySessionCorrection(sessionId);

      if (result.correctionMeta.status === "completed") {
        toast.success("Gemini correction completed.");
      } else {
        toast.error(result.correctionMeta.error ?? "Gemini correction is still unavailable.");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "The correction retry could not be completed.",
      );
    } finally {
      setRetryingSessionId(null);
    }
  }

  if (!sessions) {
    return (
      <div className="content-rule pt-6">
        <div className="h-5 w-40 animate-pulse rounded-full bg-panel-strong" />
        <div className="mt-4 space-y-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-16 animate-pulse border-b border-border" />
          ))}
        </div>
      </div>
    );
  }

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={MessageSquareQuote}
        title="No sessions yet"
        description="Your recent writing and speaking attempts will appear here after the first run through the practice workspace."
        action={
          <Link
            href="/practice?mode=writing"
            className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90"
          >
            Start first practice
          </Link>
        }
      />
    );
  }

  return (
    <div className="content-rule pt-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.28em] text-muted">Recent sessions</p>
          <h2 className="mt-2 text-xl font-semibold">Latest practice history</h2>
        </div>
        <Link
          href="/practice?mode=writing"
          className="inline-flex items-center gap-2 text-sm font-medium text-accent"
        >
          Practice again
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="mt-5">
        {sessions.map((session) => {
          const isSpeaking = session.type === "speaking";

          return (
            <div
              key={session.id}
              className="flex flex-col gap-3 border-b border-border py-4 last:border-b-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="rounded-full bg-panel-strong p-2 text-accent">
                    {isSpeaking ? (
                      <Mic2 className="h-4 w-4" />
                    ) : (
                      <MessageSquareQuote className="h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-semibold capitalize">{session.type} practice</p>
                    <p className="text-xs text-muted">{formatDateTime(session.createdAt)}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {session.correctionStatus === "failed" ? (
                    <span className="rounded-full bg-warning-soft px-2.5 py-1 text-xs font-medium text-foreground">
                      Correction failed
                    </span>
                  ) : null}
                  <span className="text-xs text-muted">
                    {sentenceCountLabel(session.correctionCount)}
                  </span>
                </div>
              </div>
              <p className="mt-3 line-clamp-2 text-sm leading-6 text-muted">
                {session.transcriptText ?? session.originalText}
              </p>
              {session.canRetry ? (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs leading-5 text-muted">
                    {session.correctionError ??
                      "Saved locally without Gemini corrections. Retry when the API is available again."}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleRetry(session.id)}
                    disabled={retryingSessionId === session.id}
                    className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border bg-panel px-4 py-2 text-sm font-semibold text-foreground transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {retryingSessionId === session.id ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : null}
                    Retry correction
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
