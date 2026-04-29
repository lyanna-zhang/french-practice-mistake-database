"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { MessageSquareQuote, Mic2, RefreshCw } from "lucide-react";

import { useCurrentPracticeStore } from "@/lib/stores/current-practice-store";
import { SpeakingPanel } from "@/components/practice/speaking-panel";
import { WritingPanel } from "@/components/practice/writing-panel";
import { PageHeader } from "@/components/shared/page-header";
import { getNextPrompt } from "@/lib/practice-prompts";
import { cn } from "@/lib/utils";
import type { PracticePrompt } from "@/types/practice";

const tabs = [
  { id: "writing", label: "Writing", icon: MessageSquareQuote },
  { id: "speaking", label: "Speaking", icon: Mic2 },
] as const;

export function PracticeWorkspace({
  initialMode,
  initialPrompt,
}: {
  initialMode: "writing" | "speaking" | null;
  initialPrompt: PracticePrompt;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const hasHydrated = useCurrentPracticeStore((state) => state.hasHydrated);
  const roundStatus = useCurrentPracticeStore((state) => state.roundStatus);
  const activeTab = useCurrentPracticeStore((state) => state.mode);
  const prompt = useCurrentPracticeStore((state) => state.prompt);
  const writingText = useCurrentPracticeStore((state) => state.writingText);
  const session = useCurrentPracticeStore((state) => state.session);
  const transcript = useCurrentPracticeStore((state) => state.transcript);
  const corrections = useCurrentPracticeStore((state) => state.corrections);
  const correctionMeta = useCurrentPracticeStore((state) => state.correctionMeta);
  const hydrateFromServer = useCurrentPracticeStore((state) => state.hydrateFromServer);
  const setMode = useCurrentPracticeStore((state) => state.setMode);
  const setPrompt = useCurrentPracticeStore((state) => state.setPrompt);
  const startFreshPractice = useCurrentPracticeStore((state) => state.startFreshPractice);
  const effectivePrompt = prompt ?? initialPrompt;
  const effectiveMode = activeTab ?? initialMode ?? "writing";
  const isCurrentRoundLocked =
    roundStatus === "active" &&
    Boolean(
      session ||
        transcript ||
        correctionMeta ||
        corrections.length > 0 ||
        writingText.trim().length > 0,
    );

  useEffect(() => {
    if (!hasHydrated) {
      return;
    }

    hydrateFromServer({
      prompt: initialPrompt,
      mode: initialMode ?? activeTab ?? "writing",
    });
  }, [activeTab, hasHydrated, hydrateFromServer, initialMode, initialPrompt]);

  function handleTabChange(nextTab: "writing" | "speaking") {
    if (isCurrentRoundLocked) {
      return;
    }

    setMode(nextTab);
    router.replace(`${pathname}?mode=${nextTab}`);
  }

  function handlePromptRefresh() {
    if (isCurrentRoundLocked) {
      return;
    }

    setPrompt(getNextPrompt(effectivePrompt.id));
  }

  function handleStartNewPractice() {
    const nextPrompt = getNextPrompt(effectivePrompt.id);
    startFreshPractice({
      prompt: nextPrompt,
      mode: effectiveMode,
    });
    router.replace(`${pathname}?mode=${effectiveMode}`);
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Practice" />

      <div className="space-y-5">
        <div className="max-w-[960px] space-y-4">
          <section className="workspace-surface max-w-[960px] px-4 py-4 sm:px-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 max-w-4xl">
                <p className="workspace-kicker">Prompt</p>
                <h2 className="mt-1 text-lg font-semibold text-foreground">
                  {effectivePrompt.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={handlePromptRefresh}
                disabled={isCurrentRoundLocked}
                className="workspace-button-secondary inline-flex h-9 w-9 shrink-0 items-center justify-center p-0 disabled:cursor-not-allowed disabled:opacity-60"
                aria-label="Regenerate prompt"
                title="Regenerate prompt"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 max-w-4xl text-[15px] leading-7 text-foreground">
              {effectivePrompt.prompt}
            </p>
          </section>

          <div
            role="tablist"
            aria-label="Response mode"
            className="inline-flex rounded-xl border border-rule bg-surface-subtle p-1"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = tab.id === effectiveMode;

              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  onClick={() => handleTabChange(tab.id)}
                  disabled={isCurrentRoundLocked && tab.id !== effectiveMode}
                  aria-selected={active}
                  className={cn(
                    "inline-flex min-h-10 items-center justify-center gap-2 rounded-[8px] px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-70",
                    active
                      ? "bg-foreground text-surface shadow-[0_1px_2px_rgba(20,24,33,0.18)]"
                      : "text-text-secondary hover:text-foreground",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {effectiveMode === "writing" ? (
          <WritingPanel
            autoFocus
            submitLabel="Check"
            sourceLabel="Feedback"
            emptyTitle="No correction yet"
            emptyDescription="Submit to review the edits."
            taskPrompt={effectivePrompt}
            onStartNewPractice={handleStartNewPractice}
          />
        ) : (
          <SpeakingPanel
            autoFocusStart
            sourceLabel="Feedback"
            emptyTitle="No transcript yet"
            emptyDescription="Record to see the transcript and edits."
            taskPrompt={effectivePrompt}
            onStartNewPractice={handleStartNewPractice}
          />
        )}
      </div>
    </div>
  );
}
