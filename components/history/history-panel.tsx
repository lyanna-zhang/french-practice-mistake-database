"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ChevronDown,
  ChevronUp,
  History as HistoryIcon,
  LoaderCircle,
  MessageSquareQuote,
  Mic2,
} from "lucide-react";
import { toast } from "sonner";

import { CorrectionList } from "@/components/practice/correction-list";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBanner } from "@/components/shared/status-banner";
import { cn, formatDateTime, sentenceCountLabel } from "@/lib/utils";
import { sessionService } from "@/services/session/session-service";
import { storageService } from "@/services/storage/storage-service";
import type { PracticeType } from "@/types/practice";

type HistoryFilter = "all" | PracticeType;

const filters: Array<{ id: HistoryFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "writing", label: "Writing" },
  { id: "speaking", label: "Speaking" },
];

function sessionIcon(type: PracticeType) {
  return type === "speaking" ? Mic2 : MessageSquareQuote;
}

export function HistoryPanel() {
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [retryingSessionId, setRetryingSessionId] = useState<string | null>(null);
  const sessions = useLiveQuery(() => storageService.getPracticeHistory(filter), [filter]);
  const expandedSession = useLiveQuery(
    () =>
      expandedSessionId
        ? storageService.getPracticeHistoryDetail(expandedSessionId)
        : Promise.resolve(null),
    [expandedSessionId],
  );

  async function handleRetry(sessionId: string) {
    setRetryingSessionId(sessionId);

    try {
      const result = await sessionService.retrySessionCorrection(sessionId);

      if (result.correctionMeta.status === "completed") {
        toast.success("Correction completed.");
      } else {
        toast.error(result.correctionMeta.error ?? "The correction is still unavailable.");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "The correction retry could not be completed.",
      );
    } finally {
      setRetryingSessionId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="History"
        title="Browse every saved practice run."
        description="Review previous writing and speaking sessions, reopen the original response, and revisit sentence-level feedback."
      />

      <SectionCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="workspace-kicker">Filters</p>
            <p className="mt-1 text-sm leading-6 text-text-secondary">
              Limit the list to writing or speaking sessions.
            </p>
          </div>
          <div className="inline-flex flex-wrap gap-2">
            {filters.map((item) => {
              const active = item.id === filter;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={cn(
                    "inline-flex min-h-10 items-center rounded-full border px-4 py-2 text-sm font-medium transition",
                    active
                      ? "border-rule bg-surface text-foreground shadow-[0_1px_2px_rgba(20,24,33,0.05)]"
                      : "border-rule/80 bg-surface-subtle/55 text-text-secondary hover:border-rule hover:bg-surface hover:text-foreground",
                  )}
                  aria-pressed={active}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </SectionCard>

      {sessions === undefined ? (
        <SectionCard className="space-y-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-24 animate-pulse rounded-2xl bg-surface-subtle/75" />
          ))}
        </SectionCard>
      ) : null}

      {sessions !== undefined && sessions.length === 0 ? (
        <EmptyState
          icon={HistoryIcon}
          title="No practice history yet"
          description="Finish your first writing or speaking run and it will appear here automatically."
        />
      ) : null}

      {sessions !== undefined && sessions.length > 0 ? (
        <SectionCard className="overflow-hidden p-0">
          <div className="flex items-center justify-between gap-3 border-b border-rule px-4 py-3 sm:px-5">
            <div>
              <p className="text-sm font-semibold text-foreground">Saved sessions</p>
              <p className="mt-1 text-sm text-text-secondary">
                Newest sessions stay at the top.
              </p>
            </div>
            <span className="text-sm tabular-nums text-text-secondary">{sessions.length}</span>
          </div>

          <div className="bg-surface">
            {sessions.map((session) => {
              const Icon = sessionIcon(session.type);
              const isExpanded = expandedSessionId === session.id;
              const isLoadingDetail = isExpanded && expandedSession === undefined;
              const detail =
                expandedSession && expandedSession.id === session.id
                  ? expandedSession
                  : null;

              return (
                <article key={session.id} className="workspace-table-row">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSessionId((current) =>
                        current === session.id ? null : session.id,
                      )
                    }
                    className="flex w-full flex-col gap-3 px-4 py-4 text-left transition hover:bg-surface-subtle/34 sm:px-5"
                    aria-expanded={isExpanded}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="rounded-full bg-surface-subtle p-2 text-accent">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold capitalize text-foreground">
                              {session.type} practice
                            </p>
                            {session.correctionStatus === "failed" ? (
                              <span className="rounded-full bg-warning-soft px-2.5 py-1 text-xs font-medium text-foreground">
                                Correction failed
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs text-text-secondary">
                            {formatDateTime(session.createdAt)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 text-text-secondary">
                        <span className="text-xs">{sentenceCountLabel(session.correctionCount)}</span>
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                    </div>

                    <p className="line-clamp-2 text-sm leading-6 text-text-secondary">
                      {session.originalText}
                    </p>
                  </button>

                  {isExpanded ? (
                    <div className="border-t border-rule bg-surface-subtle/32 px-4 py-4 sm:px-5">
                      {isLoadingDetail ? (
                        <div className="flex items-center gap-2 text-sm text-text-secondary">
                          <LoaderCircle className="h-4 w-4 animate-spin" />
                          Loading session details…
                        </div>
                      ) : null}

                      {detail ? (
                        <div className="space-y-4">
                          <SectionCard className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <p className="workspace-kicker">
                                  {detail.type === "speaking"
                                    ? "Saved transcript"
                                    : "Original response"}
                                </p>
                                <h3 className="mt-1 text-base font-semibold text-foreground">
                                  {detail.type === "speaking"
                                    ? "What you said"
                                    : "What you wrote"}
                                </h3>
                              </div>
                              <span className="workspace-pill px-3 py-1 text-sm font-medium capitalize">
                                {detail.type}
                              </span>
                            </div>
                            <div className="rounded-2xl border border-rule bg-surface-subtle/55 px-4 py-4">
                              <p className="text-[15px] leading-8 text-foreground">
                                {detail.originalText}
                              </p>
                            </div>
                          </SectionCard>

                          {detail.correctionStatus === "failed" ? (
                            <SectionCard className="space-y-4">
                              <StatusBanner
                                tone="warning"
                                title="Correction failed"
                                description={
                                  detail.correctionError ??
                                  "This session was saved without sentence-level corrections."
                                }
                              />
                              {detail.canRetry ? (
                                <div className="flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => handleRetry(detail.id)}
                                    disabled={retryingSessionId === detail.id}
                                    className="workspace-button-secondary inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60"
                                  >
                                    {retryingSessionId === detail.id ? (
                                      <LoaderCircle className="h-4 w-4 animate-spin" />
                                    ) : null}
                                    Retry correction
                                  </button>
                                </div>
                              ) : null}
                            </SectionCard>
                          ) : (
                            <CorrectionList
                              corrections={detail.corrections}
                              sourceLabel="Saved feedback"
                            />
                          )}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
}
