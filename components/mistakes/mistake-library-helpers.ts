import type { MistakeRecord, ReviewCategoryFilter } from "@/types/database";

export type MistakeSortOption =
  | "count-desc"
  | "recent-desc"
  | "category-asc"
  | "wrong-asc";

function compareText(left: string, right: string) {
  return left.localeCompare(right, undefined, { sensitivity: "base" });
}

function recentTimestamp(mistake: MistakeRecord) {
  if (typeof mistake.last_seen_at === "string" && mistake.last_seen_at.trim()) {
    return mistake.last_seen_at;
  }

  if (typeof mistake.last_seen === "string" && mistake.last_seen.trim()) {
    return `${mistake.last_seen}T00:00:00.000Z`;
  }

  return "";
}

function matchesSearch(mistake: MistakeRecord, query: string) {
  if (!query) {
    return true;
  }

  const haystack = [
    mistake.wrong,
    mistake.correct,
    mistake.wrong_sentence ?? "",
    mistake.correct_sentence,
  ]
    .join(" ")
    .toLocaleLowerCase();

  return haystack.includes(query);
}

function sortMistakes<T extends MistakeRecord>(mistakes: T[], sort: MistakeSortOption) {
  return [...mistakes].sort((left, right) => {
    if (sort === "recent-desc") {
      const byRecent = recentTimestamp(right).localeCompare(recentTimestamp(left));
      if (byRecent !== 0) {
        return byRecent;
      }

      const byDate = right.last_seen.localeCompare(left.last_seen);
      if (byDate !== 0) {
        return byDate;
      }

      return right.count - left.count;
    }

    if (sort === "category-asc") {
      const byCategory = compareText(left.type, right.type);
      if (byCategory !== 0) {
        return byCategory;
      }

      if (left.count !== right.count) {
        return right.count - left.count;
      }

      return compareText(left.wrong, right.wrong);
    }

    if (sort === "wrong-asc") {
      const byWrong = compareText(left.wrong, right.wrong);
      if (byWrong !== 0) {
        return byWrong;
      }

      return compareText(left.correct, right.correct);
    }

    if (left.count !== right.count) {
      return right.count - left.count;
    }

    return right.last_seen.localeCompare(left.last_seen);
  });
}

export function filterAndSortMistakes<T extends MistakeRecord>(
  mistakes: T[],
  category: ReviewCategoryFilter,
  search: string,
  sort: MistakeSortOption,
) {
  const normalizedQuery = search.trim().toLocaleLowerCase();

  const filtered = mistakes.filter((mistake) => {
    if (category !== "All" && mistake.type !== category) {
      return false;
    }

    return matchesSearch(mistake, normalizedQuery);
  });

  return sortMistakes(filtered, sort);
}
