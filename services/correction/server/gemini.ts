import { areTextsEquivalentForComparison, hasMeaningfulComparisonText } from "@/lib/text-normalization";
import type { CorrectionRequest } from "@/services/correction/types";
import type {
  ErrorType,
  InlineCorrectionNote,
  SentenceCorrection,
} from "@/types/practice";

const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${
  process.env.GEMINI_CORRECTION_MODEL ?? "gemini-2.5-flash"
}:generateContent`;
const RETRYABLE_STATUS_CODES = new Set([429, 500, 502, 503, 504]);
const MAX_RETRY_ATTEMPTS = 3;

const errorTypes: ErrorType[] = [
  "grammar",
  "agreement",
  "articles",
  "conjugation",
  "word-choice",
  "register",
  "spelling",
  "syntax",
];

interface ModelInlineNote {
  kind: "replace" | "insert" | "delete";
  from: string;
  to: string;
  label: string;
  detail: string;
}

interface ModelCorrection {
  originalSentence: string;
  correctedSentence: string;
  betterExpression: string;
  shortExplanation: string;
  primaryErrorType: ErrorType;
  errorTypes: ErrorType[];
  grammarTag: string;
  confidence: number;
  inlineNotes: ModelInlineNote[];
  usefulExpressions: string[];
}

interface ModelCorrectionResponse {
  corrections: ModelCorrection[];
}

class GeminiRequestError extends Error {
  status?: number;
  retryable: boolean;

  constructor(message: string, options: { status?: number; retryable: boolean } = { retryable: false }) {
    super(message);
    this.name = "GeminiRequestError";
    this.status = options.status;
    this.retryable = options.retryable;
  }
}

function createDiffs(originalSentence: string, correctedSentence: string) {
  if (areTextsEquivalentForComparison(originalSentence, correctedSentence)) {
    return [];
  }

  return [
    {
      type: "replace" as const,
      from: originalSentence,
      to: correctedSentence,
    },
  ];
}

function normalizeInlineNotes(notes: ModelInlineNote[]): InlineCorrectionNote[] {
  return notes
    .map((note, index) => ({
      id: `gemini-note-${index}`,
      kind: note.kind,
      from: note.from || undefined,
      to: note.to || undefined,
      label: note.label,
      detail: note.detail || undefined,
    }))
    .filter((note) => {
      const from = note.from ?? "";
      const to = note.to ?? "";

      if (!hasMeaningfulComparisonText(`${from}${to}`)) {
        return false;
      }

      return !areTextsEquivalentForComparison(from, to);
    });
}

export function normalizeGeminiCorrections(
  input: CorrectionRequest,
  raw: ModelCorrectionResponse,
): SentenceCorrection[] {
  const createdAt = new Date().toISOString();

  return input.sentences.map((sentence, index) => {
    const modelCorrection = raw.corrections[index];
    const rawCorrectedSentence = modelCorrection?.correctedSentence?.trim() || sentence;
    const correctedSentence = areTextsEquivalentForComparison(sentence, rawCorrectedSentence)
      ? sentence
      : rawCorrectedSentence;
    const primaryErrorType = modelCorrection?.primaryErrorType ?? "grammar";
    const confidence = Number(
      Math.min(1, Math.max(0, modelCorrection?.confidence ?? 0.84)).toFixed(2),
    );
    const inlineNotes = normalizeInlineNotes(modelCorrection?.inlineNotes ?? []);

    return {
      id: crypto.randomUUID(),
      sourceType: input.sourceType,
      sessionId: input.sessionId,
      sentenceIndex: index,
      originalSentence: sentence,
      correctedSentence,
      betterExpression: modelCorrection?.betterExpression?.trim() || correctedSentence,
      shortExplanation:
        modelCorrection?.shortExplanation?.trim() || "A clearer French phrasing is used here.",
      primaryErrorType,
      errorTypes:
        modelCorrection?.errorTypes?.length &&
        modelCorrection.errorTypes.every((type) => errorTypes.includes(type))
          ? modelCorrection.errorTypes
          : [primaryErrorType],
      grammarTag: modelCorrection?.grammarTag?.trim() || undefined,
      confidence,
      diffs: createDiffs(sentence, correctedSentence),
      inlineNotes,
      usefulExpressions:
        modelCorrection?.usefulExpressions?.map((item) => item.trim()).filter(Boolean) ?? [],
      createdAt,
    } satisfies SentenceCorrection;
  });
}

function createSchema() {
  return {
    type: "object",
    properties: {
      corrections: {
        type: "array",
        items: {
          type: "object",
          properties: {
            originalSentence: { type: "string" },
            correctedSentence: { type: "string" },
            betterExpression: { type: "string" },
            shortExplanation: { type: "string" },
            primaryErrorType: { type: "string", enum: errorTypes },
            errorTypes: {
              type: "array",
              items: { type: "string", enum: errorTypes },
            },
            grammarTag: { type: "string" },
            confidence: { type: "number" },
            inlineNotes: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  kind: {
                    type: "string",
                    enum: ["replace", "insert", "delete"],
                  },
                  from: { type: "string" },
                  to: { type: "string" },
                  label: { type: "string" },
                  detail: { type: "string" },
                },
                required: ["kind", "from", "to", "label", "detail"],
              },
            },
            usefulExpressions: {
              type: "array",
              items: { type: "string" },
            },
          },
          required: [
            "originalSentence",
            "correctedSentence",
            "betterExpression",
            "shortExplanation",
            "primaryErrorType",
            "errorTypes",
            "grammarTag",
            "confidence",
            "inlineNotes",
            "usefulExpressions",
          ],
        },
      },
    },
    required: ["corrections"],
  };
}

function createPayload(input: CorrectionRequest) {
  const sentenceList = input.sentences
    .map((sentence, index) => `${index + 1}. ${sentence}`)
    .join("\n");

  return {
    systemInstruction: {
      parts: [
        {
          text: "You are an expert French teacher correcting learner output. Return only valid JSON matching the provided schema. Keep corrections minimal, accurate, and sentence-aligned. Ignore purely typographic differences such as curly versus straight apostrophes, quote variants, repeated spaces, and punctuation-only formatting changes unless they change meaning. Do not label those as spelling errors. Use short inline note labels such as article, accord, verbe, mot, plus naturel, orthographe, ordre, grammaire. Keep usefulExpressions short: 0 to 2 concise French chunks. shortExplanation must be one short sentence.",
        },
      ],
    },
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Correct this French learner text sentence by sentence.\n\nSource type: ${input.sourceType}\n\nFull text:\n${input.text}\n\nSentences:\n${sentenceList}`,
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
      responseJsonSchema: createSchema(),
    },
  };
}

function isRetryableStatus(status: number) {
  return RETRYABLE_STATUS_CODES.has(status);
}

function isRetryableError(error: unknown) {
  if (error instanceof GeminiRequestError) {
    return error.retryable;
  }

  return error instanceof TypeError;
}

function waitForRetry(attempt: number) {
  const delayMs = 250 * 2 ** attempt;
  return new Promise((resolve) => setTimeout(resolve, delayMs));
}

async function requestGemini(input: CorrectionRequest) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new GeminiRequestError("Missing GEMINI_API_KEY for real correction.", {
      retryable: false,
    });
  }

  const response = await fetch(GEMINI_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify(createPayload(input)),
  });

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
        }>;
      };
    }>;
    error?: {
      message?: string;
    };
  };

  if (!response.ok) {
    throw new GeminiRequestError(
      payload.error?.message ?? "Gemini correction request failed.",
      {
        status: response.status,
        retryable: isRetryableStatus(response.status),
      },
    );
  }

  const content = payload.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!content) {
    throw new GeminiRequestError("Gemini returned an empty correction payload.", {
      retryable: false,
    });
  }

  return normalizeGeminiCorrections(
    input,
    JSON.parse(content) as ModelCorrectionResponse,
  );
}

export async function correctWithGemini(input: CorrectionRequest) {
  for (let attempt = 0; attempt < MAX_RETRY_ATTEMPTS; attempt += 1) {
    try {
      return await requestGemini(input);
    } catch (error) {
      if (!isRetryableError(error) || attempt === MAX_RETRY_ATTEMPTS - 1) {
        throw error;
      }

      await waitForRetry(attempt);
    }
  }

  throw new GeminiRequestError("Gemini correction request failed after retries.", {
    retryable: false,
  });
}
