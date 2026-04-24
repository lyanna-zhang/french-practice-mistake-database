"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpenText, Search } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { storageService } from "@/services/storage/storage-service";
import {
  MISTAKE_CATEGORIES,
  type MistakeLibraryItem,
  type ReviewCategoryFilter,
} from "@/types/database";

import {
  filterAndSortMistakes,
  type MistakeSortOption,
} from "./mistake-library-helpers";

const SORT_OPTIONS: Array<{ value: MistakeSortOption; label: string }> = [
  { value: "count-desc", label: "Most frequent first" },
  { value: "recent-desc", label: "Most recent first" },
  { value: "category-asc", label: "Category" },
  { value: "wrong-asc", label: "Wrong expression A-Z" },
];

export function formatLastSeen(lastSeenAt?: string, fallbackDate?: string) {
  if (typeof lastSeenAt === "string" && lastSeenAt.trim()) {
    const parsed = new Date(lastSeenAt);

    if (!Number.isNaN(parsed.getTime())) {
      return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(parsed);
    }
  }

  return fallbackDate ?? "";
}

function HighlightedExample({
  sentence,
  highlightText,
}: {
  sentence: string;
  highlightText: string;
}) {
  if (!highlightText) {
    return <>{sentence}</>;
  }

  const exactIndex = sentence.indexOf(highlightText);
  const matchIndex =
    exactIndex >= 0
      ? exactIndex
      : sentence.toLocaleLowerCase().indexOf(highlightText.toLocaleLowerCase());

  if (matchIndex < 0) {
    return <>{sentence}</>;
  }

  const before = sentence.slice(0, matchIndex);
  const matched = sentence.slice(matchIndex, matchIndex + highlightText.length);
  const after = sentence.slice(matchIndex + highlightText.length);

  return (
    <>
      {before}
      <span className="rounded-sm bg-accent/10 px-0.5 font-medium underline decoration-accent/60 decoration-2 underline-offset-3">
        {matched}
      </span>
      {after}
    </>
  );
}

function MistakeItem({
  mistake,
  correctSentence,
}: {
  mistake: MistakeLibraryItem;
  correctSentence: string;
}) {
  return (
    <article className="workspace-table-row px-4 py-3.5 sm:px-5">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1.45fr)_148px] lg:items-start lg:gap-5">
        <div className="min-w-0">
          <p className="text-sm font-medium leading-6 text-foreground sm:text-base">
            <span className="break-words text-foreground/80">{mistake.wrong}</span>
            <span className="mx-2 text-text-secondary">→</span>
            <span className="break-words font-semibold text-accent">{mistake.correct}</span>
          </p>
        </div>

        <p className="min-w-0 text-sm leading-6 text-text-secondary">
          <HighlightedExample sentence={correctSentence} highlightText={mistake.correct} />
        </p>

        <div className="shrink-0 text-xs leading-5 text-text-secondary lg:w-[148px] lg:text-right">
          <p>{mistake.type}</p>
          {mistake.ignored_for_review ? (
            <p className="mt-1">
              <span className="workspace-pill px-2 py-0.5 text-[11px] font-medium">
                Ignored for review
              </span>
            </p>
          ) : null}
          <p className="mt-1">{formatLastSeen(mistake.last_seen_at, mistake.last_seen)}</p>
        </div>
      </div>
    </article>
  );
}

function ListHeader() {
  return (
    <div className="hidden border-b border-rule bg-surface-subtle/72 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-text-secondary lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1.45fr)_148px] lg:gap-5 sm:px-5">
      <p>Wrong → Correct</p>
      <p>Correct sentence</p>
      <p className="text-right">Details</p>
    </div>
  );
}

export function MistakeLibrary() {
  const [mistakes, setMistakes] = useState<MistakeLibraryItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<ReviewCategoryFilter>("All");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<MistakeSortOption>("count-desc");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadMistakes() {
      setIsLoading(true);
      setError(null);

      try {
        const nextMistakes = await storageService.getMistakeLibraryItems();

        if (!cancelled) {
          setMistakes(nextMistakes);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "The mistake database could not be loaded.",
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadMistakes();

    return () => {
      cancelled = true;
    };
  }, []);

  const visibleMistakes = useMemo(
    () => filterAndSortMistakes(mistakes, selectedCategory, search, sort),
    [mistakes, search, selectedCategory, sort],
  );

  if (isLoading) {
    return <div className="text-sm text-muted">Loading your mistake library…</div>;
  }

  if (error) {
    return <div className="text-sm text-danger">{error}</div>;
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Mistakes"
        title="Browse your mistake library."
        description="Scan recurring expressions, filter by category, and read the corrected sentence in a compact reference view."
      />

      <SectionCard className="space-y-4">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.6fr)_minmax(220px,0.9fr)_minmax(220px,0.9fr)]">
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-foreground">Search</span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search wrong, correct, or sentence"
                className="workspace-field py-2.5 pl-10 pr-4 text-sm outline-none transition"
              />
            </div>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-foreground">Category</span>
            <select
              value={selectedCategory}
              onChange={(event) =>
                setSelectedCategory(event.target.value as ReviewCategoryFilter)
              }
              className="workspace-field px-4 py-2.5 text-sm outline-none transition"
            >
              <option value="All">All categories</option>
              {MISTAKE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-foreground">Sort</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as MistakeSortOption)}
              className="workspace-field px-4 py-2.5 text-sm outline-none transition"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </SectionCard>

      {mistakes.length === 0 ? (
        <EmptyState
          icon={BookOpenText}
          title="No mistakes saved yet"
          description="Finish a practice run first. Your cleaned mistake patterns will appear here as your personal mistake library."
        />
      ) : null}

      {mistakes.length > 0 && visibleMistakes.length === 0 ? (
        <EmptyState
          icon={BookOpenText}
          title="No mistakes match this view"
          description="Try a different category or clear the search to browse the rest of your mistake library."
        />
      ) : null}

      {visibleMistakes.length > 0 ? (
        <SectionCard className="overflow-hidden p-0">
          <ListHeader />
          {visibleMistakes.map((mistake) => (
            <MistakeItem
              key={mistake.id}
              mistake={mistake}
              correctSentence={mistake.correct_sentence}
            />
          ))}
        </SectionCard>
      ) : null}
    </div>
  );
}
