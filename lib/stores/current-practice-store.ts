"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { CorrectionExecution } from "@/services/correction/types";
import type { TranscriptionResult } from "@/services/transcription/types";
import type {
  PracticePrompt,
  PracticeReviewItem,
  PracticeSession,
  PracticeType,
  SentenceCorrection,
} from "@/types/practice";

type PracticeRoundStatus = "idle" | "active";

type PracticeRoundSnapshot = {
  roundStatus: PracticeRoundStatus;
  mode: PracticeType;
  prompt: PracticePrompt | null;
  writingText: string;
  session: PracticeSession | null;
  transcript: TranscriptionResult | null;
  corrections: SentenceCorrection[];
  reviewItems: PracticeReviewItem[];
  correctionMeta: CorrectionExecution | null;
};

type PracticeStoreState = PracticeRoundSnapshot & {
  hasHydrated: boolean;
  hydrateFromServer: (input: { prompt: PracticePrompt; mode: PracticeType }) => void;
  setMode: (mode: PracticeType) => void;
  setPrompt: (prompt: PracticePrompt) => void;
  setWritingText: (text: string) => void;
  setReviewItems: (items: PracticeReviewItem[]) => void;
  storeWritingResult: (input: {
    prompt?: PracticePrompt | null;
    text: string;
    session: PracticeSession;
    corrections: SentenceCorrection[];
    correctionMeta: CorrectionExecution;
  }) => void;
  storeSpeakingResult: (input: {
    prompt?: PracticePrompt | null;
    session: PracticeSession;
    transcript: TranscriptionResult;
    corrections: SentenceCorrection[];
    correctionMeta: CorrectionExecution;
  }) => void;
  storeRetryResult: (input: {
    corrections: SentenceCorrection[];
    correctionMeta: CorrectionExecution;
  }) => void;
  startFreshPractice: (input: { prompt: PracticePrompt; mode: PracticeType }) => void;
  resetForTests: () => void;
  setHasHydrated: (value: boolean) => void;
};

const baseSnapshot: PracticeRoundSnapshot = {
  roundStatus: "idle",
  mode: "writing",
  prompt: null,
  writingText: "",
  session: null,
  transcript: null,
  corrections: [],
  reviewItems: [],
  correctionMeta: null,
};

const clearedRoundState = {
  writingText: "",
  session: null,
  transcript: null,
  corrections: [],
  reviewItems: [],
  correctionMeta: null,
} satisfies Pick<
  PracticeRoundSnapshot,
  | "writingText"
  | "session"
  | "transcript"
  | "corrections"
  | "reviewItems"
  | "correctionMeta"
>;

export const useCurrentPracticeStore = create<PracticeStoreState>()(
  persist(
    (set) => ({
      ...baseSnapshot,
      hasHydrated: false,

      hydrateFromServer: ({ prompt, mode }) => {
        set((state) => {
          if (state.roundStatus === "active" && state.prompt) {
            return state;
          }

          return {
            ...state,
            ...clearedRoundState,
            roundStatus: "idle",
            prompt,
            mode,
          };
        });
      },

      setMode: (mode) => {
        set({ mode });
      },

      setPrompt: (prompt) => {
        set({ prompt });
      },

      setWritingText: (text) => {
        set((state) => ({
          writingText: text,
          mode: "writing",
          roundStatus:
            state.roundStatus === "active" || text.trim().length > 0
              ? "active"
              : state.roundStatus,
        }));
      },

      setReviewItems: (reviewItems) => {
        set({ reviewItems });
      },

      storeWritingResult: ({ prompt, text, session, corrections, correctionMeta }) => {
        set((state) => ({
          roundStatus: "active",
          mode: "writing",
          prompt: prompt ?? state.prompt,
          writingText: text,
          session,
          transcript: null,
          corrections,
          reviewItems: [],
          correctionMeta,
        }));
      },

      storeSpeakingResult: ({
        prompt,
        session,
        transcript,
        corrections,
        correctionMeta,
      }) => {
        set((state) => ({
          roundStatus: "active",
          mode: "speaking",
          prompt: prompt ?? state.prompt,
          writingText: "",
          session,
          transcript,
          corrections,
          reviewItems: [],
          correctionMeta,
        }));
      },

      storeRetryResult: ({ corrections, correctionMeta }) => {
        set({
          corrections,
          correctionMeta,
        });
      },

      startFreshPractice: ({ prompt, mode }) => {
        set({
          ...baseSnapshot,
          ...clearedRoundState,
          roundStatus: "active",
          prompt,
          mode,
          hasHydrated: true,
        });
      },

      resetForTests: () => {
        set({
          ...baseSnapshot,
          hasHydrated: true,
        });
      },

      setHasHydrated: (value) => {
        set({ hasHydrated: value });
      },
    }),
    {
      name: "current-practice-round",
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({
        roundStatus: state.roundStatus,
        mode: state.mode,
        prompt: state.prompt,
        writingText: state.writingText,
        session: state.session,
        transcript: state.transcript,
        corrections: state.corrections,
        reviewItems: state.reviewItems,
        correctionMeta: state.correctionMeta,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);

export function resetCurrentPracticeStore() {
  useCurrentPracticeStore.persist.clearStorage();
  useCurrentPracticeStore.getState().resetForTests();
}
