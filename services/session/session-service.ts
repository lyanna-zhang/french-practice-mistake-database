import { splitIntoSentences } from "@/lib/sentence-utils";
import { correctionService } from "@/services/correction";
import type { CorrectionService } from "@/services/correction";
import { storageService } from "@/services/storage/storage-service";
import { transcribeViaAppApi } from "@/services/transcription/client";
import type {
  ClientTranscriptionRequest,
  TranscriptionResult,
} from "@/services/transcription/types";
import type { AppSettings, PracticeSession } from "@/types/practice";

interface WritingInput {
  text: string;
}

interface SpeakingInput {
  audioBlob: Blob;
  mimeType: string;
  settings: AppSettings;
}

interface SessionServiceDependencies {
  correctionService: CorrectionService;
  storageService: typeof storageService;
  transcribeAudio: (input: ClientTranscriptionRequest) => Promise<TranscriptionResult>;
}

function createSession(
  type: PracticeSession["type"],
  originalText: string,
  transcriptText?: string,
) {
  const timestamp = new Date().toISOString();

  return {
    id: crypto.randomUUID(),
    type,
    originalText,
    transcriptText,
    createdAt: timestamp,
    updatedAt: timestamp,
  } satisfies PracticeSession;
}

export function createSessionService(dependencies: SessionServiceDependencies) {
  return {
    async runWritingPractice(input: WritingInput) {
      const text = input.text.trim();

      if (!text) {
        throw new Error("Enter some French text before submitting.");
      }

      const session = createSession("writing", text);
      const sentences = splitIntoSentences(text);
      const correctionResult = await dependencies.correctionService.correct({
        sessionId: session.id,
        sourceType: "writing",
        text,
        sentences,
      });
      const corrections =
        correctionResult.status === "completed" ? correctionResult.corrections : [];

      if (correctionResult.status === "completed") {
        await dependencies.storageService.saveSessionWithCorrections(session, corrections, {
          correctionMode: correctionResult.mode,
        });
      } else {
        await dependencies.storageService.savePendingSessionCorrection(session, sentences, {
          correctionMode: correctionResult.mode,
          correctionError: correctionResult.error,
        });
      }

      return { session, corrections, correctionMeta: correctionResult };
    },

    async runSpeakingPractice(input: SpeakingInput) {
      const transcription = await dependencies.transcribeAudio({
        audioBlob: input.audioBlob,
        mimeType: input.mimeType,
        endpoint: input.settings.localWhisperEndpoint,
        preferredMode: input.settings.preferredTranscriptionMode,
        localWhisperEnabled: input.settings.localWhisperEnabled,
        language: "fr",
      });

      const transcriptText = transcription.text.trim();

      if (!transcriptText) {
        throw new Error("No transcript was returned from the transcription layer.");
      }

      const session = createSession("speaking", transcriptText, transcriptText);
      const sentences = splitIntoSentences(transcriptText);
      const correctionResult = await dependencies.correctionService.correct({
        sessionId: session.id,
        sourceType: "speaking",
        text: transcriptText,
        sentences,
      });
      const corrections =
        correctionResult.status === "completed" ? correctionResult.corrections : [];

      if (correctionResult.status === "completed") {
        await dependencies.storageService.saveSessionWithCorrections(session, corrections, {
          correctionMode: correctionResult.mode,
        });
      } else {
        await dependencies.storageService.savePendingSessionCorrection(session, sentences, {
          correctionMode: correctionResult.mode,
          correctionError: correctionResult.error,
        });
      }

      return {
        session,
        transcript: transcription,
        corrections,
        correctionMeta: correctionResult,
      };
    },

    async retrySessionCorrection(sessionId: string) {
      const retryInput = await dependencies.storageService.getSessionRetryInput(sessionId);
      const correctionResult = await dependencies.correctionService.correct(
        {
          sessionId,
          sourceType: retryInput.session.type,
          text: retryInput.session.originalText,
          sentences: retryInput.sentences,
        },
        {
          preferredMode: "gemini",
        },
      );

      if (correctionResult.status === "completed") {
        await dependencies.storageService.replacePendingSessionCorrection(
          retryInput.session,
          correctionResult.corrections,
          {
            correctionMode: correctionResult.mode,
            createdAtOverride: retryInput.session.createdAt,
          },
        );
      } else {
        await dependencies.storageService.updateSessionCorrectionFailure(sessionId, {
          correctionMode: correctionResult.mode,
          correctionError: correctionResult.error,
        });
      }

      return {
        session: retryInput.session,
        corrections:
          correctionResult.status === "completed" ? correctionResult.corrections : [],
        correctionMeta: correctionResult,
      };
    },
  };
}

export const sessionService = createSessionService({
  correctionService,
  storageService,
  transcribeAudio: transcribeViaAppApi,
});

export type SessionService = typeof sessionService;
