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
      <PageHeader
        eyebrow="Practice"
        title="Practice speaking and writing in French."
        description="Read the prompt, answer in writing or speech, and review the correction before moving to the next round."
      />

      <div className="space-y-5">
        <div className="max-w-[960px] space-y-4">
          <section className="workspace-surface max-w-[760px] px-3 py-3 sm:px-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="sm:max-w-[180px]">
                <p className="workspace-kicker">Response mode</p>
                <p className="mt-1 text-sm leading-6 text-text-secondary">
                  Choose how you want to answer.
                </p>
              </div>

              <div className="inline-flex w-full flex-col rounded-xl border border-rule bg-surface-subtle p-1 sm:w-auto sm:min-w-[360px] sm:flex-row">
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = tab.id === effectiveMode;

                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleTabChange(tab.id)}
                      disabled={isCurrentRoundLocked && tab.id !== effectiveMode}
                      aria-pressed={active}
                      className={cn(
                        "flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[10px] px-5 py-3 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-70 sm:justify-start",
                        active
                          ? "bg-surface text-foreground shadow-[0_1px_2px_rgba(20,24,33,0.05)]"
                          : "text-text-secondary hover:text-foreground",
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4",
                          active ? "text-accent" : "text-text-secondary",
                        )}
                      />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="workspace-surface max-w-[960px] px-4 py-4 sm:px-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 max-w-4xl">
                <p className="workspace-kicker">Today&apos;s prompt</p>
                <h2 className="mt-1 text-lg font-semibold text-foreground">
                  {effectivePrompt.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={handlePromptRefresh}
                disabled={isCurrentRoundLocked}
                className="workspace-button-secondary inline-flex h-9 w-9 shrink-0 items-center justify-center p-0 disabled:cursor-not-allowed disabled:opacity-60"
                aria-label="Regenerate today's prompt"
                title="Regenerate today's prompt"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 max-w-4xl text-[15px] leading-7 text-foreground">
              {effectivePrompt.prompt}
            </p>
          </section>
        </div>

        {effectiveMode === "writing" ? (
          <WritingPanel
            autoFocus
            title="Write in French"
            description="Draft your answer, then review the edits."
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
            title="Speak in French"
            description="Record your answer, then review the transcript and edits."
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
