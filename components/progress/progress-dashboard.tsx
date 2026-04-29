"use client";

import { useEffect, useMemo, useState } from "react";
import { BarChart3 } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { storageService } from "@/services/storage/storage-service";
import { MISTAKE_CATEGORIES, type PracticeDatabase } from "@/types/database";

type DashboardState = {
  totalSentences: number;
  totalMistakes: number;
  totalReviewCards: number;
  masteredReviewCards: number;
  categoryCounts: Record<(typeof MISTAKE_CATEGORIES)[number], number>;
};

function deriveDashboardState(database: PracticeDatabase): DashboardState {
  const masteredReviewCards = database.review_cards.filter((card) => card.is_mastered).length;
  const categoryCounts = MISTAKE_CATEGORIES.reduce<Record<(typeof MISTAKE_CATEGORIES)[number], number>>(
    (counts, category) => {
      counts[category] = 0;
      return counts;
    },
    {
      Preposition: 0,
      Collocation: 0,
      "Gender / Article": 0,
      "Verb / Tense": 0,
      Structure: 0,
      "Natural Expression": 0,
    },
  );

  for (const mistake of database.mistakes) {
    categoryCounts[mistake.type] += mistake.count;
  }

  return {
    totalSentences: database.sentences.length,
    totalMistakes: database.mistakes.length,
    totalReviewCards: database.review_cards.length,
    masteredReviewCards,
    categoryCounts,
  };
}

function OverviewMetric({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div className="workspace-table-row flex items-center justify-between gap-4 py-3">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <p className="text-base font-semibold tabular-nums text-foreground">{value}</p>
    </div>
  );
}

export function ProgressDashboard() {
  const [database, setDatabase] = useState<PracticeDatabase | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function refresh() {
      setIsLoading(true);
      setError(null);

      try {
        const nextDatabase = await storageService.loadDatabase();
        setDatabase(nextDatabase);
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "The progress data could not be loaded.",
        );
      } finally {
        setIsLoading(false);
      }
    }

    void refresh();
  }, []);

  const dashboard = useMemo(
    () => (database ? deriveDashboardState(database) : null),
    [database],
  );
  const maxCategoryCount = useMemo(() => {
    if (!dashboard) {
      return 0;
    }

    return Math.max(...Object.values(dashboard.categoryCounts), 0);
  }, [dashboard]);
  const masteryPercent = useMemo(() => {
    if (!dashboard || dashboard.totalReviewCards === 0) {
      return 0;
    }

    return Math.round((dashboard.masteredReviewCards / dashboard.totalReviewCards) * 100);
  }, [dashboard]);

  if (isLoading) {
    return <div className="text-sm text-muted">Loading your progress…</div>;
  }

  if (error && !database) {
    return <div className="text-sm text-danger">{error}</div>;
  }

  if (!database || !dashboard) {
    return <div className="text-sm text-danger">The progress data could not be loaded.</div>;
  }

  const hasAnyData = dashboard.totalSentences > 0 || dashboard.totalMistakes > 0;

  if (!hasAnyData) {
    return (
      <div className="space-y-6">
        <PageHeader title="Progress" />
        <EmptyState
          icon={BarChart3}
          title="No practice data yet"
          description="Finish a practice run to start tracking sentence volume, review mastery, and recurring mistake patterns."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-[960px]">
      <PageHeader title="Progress" />

      <SectionCard className="space-y-4">
        <div>
          <p className="workspace-kicker">Overview</p>
          <h2 className="mt-1 text-lg font-semibold text-foreground">Practice totals</h2>
        </div>

        <div className="border-t border-rule">
          <OverviewMetric label="Total Sentences" value={dashboard.totalSentences} />
          <OverviewMetric label="Total Mistakes" value={dashboard.totalMistakes} />
        </div>
      </SectionCard>

      <SectionCard className="space-y-5">
        <div>
          <p className="workspace-kicker">Review</p>
          <h2 className="mt-1 text-lg font-semibold text-foreground">Mastery</h2>
        </div>

        {dashboard.totalReviewCards === 0 ? (
          <p className="text-sm text-text-secondary">
            No review cards yet. Keep practicing to build your review deck.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="h-2.5 overflow-hidden rounded-full bg-surface-strong">
              <div
                className="h-full rounded-full bg-accent transition-[width]"
                style={{ width: `${masteryPercent}%` }}
              />
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-base font-medium text-foreground">
                {dashboard.masteredReviewCards} / {dashboard.totalReviewCards}
              </p>
              <p className="text-sm tabular-nums text-text-secondary">{masteryPercent}%</p>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard className="space-y-5">
        <div>
          <p className="workspace-kicker">Patterns</p>
          <h2 className="mt-1 text-lg font-semibold text-foreground">Mistakes by category</h2>
        </div>

        {dashboard.totalMistakes === 0 ? (
          <p className="text-sm text-text-secondary">
            Mistake patterns will appear here once you have saved corrections.
          </p>
        ) : (
          <div className="space-y-3">
            {MISTAKE_CATEGORIES.map((category) => {
              const value = dashboard.categoryCounts[category];
              const width = maxCategoryCount > 0 ? Math.max((value / maxCategoryCount) * 100, value > 0 ? 6 : 0) : 0;

              return (
                <div
                  key={category}
                  className="grid items-center gap-3 sm:grid-cols-[160px_minmax(0,1fr)_48px]"
                >
                  <p className="text-sm text-foreground">{category}</p>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-strong">
                    <div
                      className="h-full rounded-full bg-accent/80"
                      style={{ width: `${width}%` }}
                    />
                  </div>
                  <p className="text-right text-sm tabular-nums text-text-secondary">{value}</p>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
