"use client";

import { RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { useCurrentPracticeStore } from "@/lib/stores/current-practice-store";
import { storageService } from "@/services/storage/storage-service";

export function ReviewItemsCard() {
  const reviewItems = useCurrentPracticeStore((state) => state.reviewItems);
  const setReviewItems = useCurrentPracticeStore((state) => state.setReviewItems);

  async function handleToggleIgnored(reviewCardId: string, nextIgnored: boolean) {
    try {
      await storageService.setReviewCardIgnored(reviewCardId, nextIgnored);
      setReviewItems(
        reviewItems.map((item) =>
          item.id === reviewCardId ? { ...item, isIgnored: nextIgnored } : item,
        ),
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "The review item could not be updated.",
      );
    }
  }

  return (
    <section className="max-w-[560px] overflow-hidden rounded-2xl border border-rule bg-surface shadow-[0_1px_2px_rgba(20,24,33,0.05)]">
      <div className="border-b border-rule px-4 py-2.5">
        <p className="text-sm font-semibold text-foreground">Review items</p>
      </div>

      <div className="bg-surface">
        {reviewItems.length > 0 ? (
          reviewItems.map((item) => (
            <div
              key={item.id}
              className="workspace-table-row flex items-center justify-between gap-3 px-4 py-2.5"
            >
              <p className="min-w-0 truncate pr-3 text-sm text-foreground">{item.label}</p>
              {item.isIgnored ? (
                <div className="flex shrink-0 items-center gap-2">
                  <span className="workspace-pill px-2 py-0.5 text-[11px] font-medium">
                    Ignored
                  </span>
                  <button
                    type="button"
                    onClick={() => handleToggleIgnored(item.id, false)}
                    className="workspace-button-ghost inline-flex min-h-8 items-center gap-1 px-2.5 py-1 text-xs font-medium"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Undo
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => handleToggleIgnored(item.id, true)}
                  className="workspace-button-ghost shrink-0 whitespace-nowrap px-2.5 py-1 text-xs font-medium"
                >
                  Ignore
                </button>
              )}
            </div>
          ))
        ) : (
          <div className="px-4 py-3">
            <p className="text-sm text-text-secondary">Nothing queued for review.</p>
          </div>
        )}
      </div>
    </section>
  );
}
