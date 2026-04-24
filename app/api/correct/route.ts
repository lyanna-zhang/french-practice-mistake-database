import { NextResponse } from "next/server";

import { correctWithFallback } from "@/services/correction/server";
import type {
  CorrectionRoutePayload,
  CorrectionRouteRequest,
} from "@/services/correction/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = (await request.json()) as CorrectionRouteRequest;

  if (!body.text || !Array.isArray(body.sentences) || body.sentences.length === 0) {
    return NextResponse.json<CorrectionRoutePayload>(
      {
        ok: false,
        data: {
          corrections: [],
          status: "failed",
          mode: "mock",
          fallbackUsed: false,
          error: "Missing correction input.",
        },
      },
      { status: 400 },
    );
  }

  const result = await correctWithFallback({
    input: {
      sessionId: body.sessionId,
      sourceType: body.sourceType,
      text: body.text,
      sentences: body.sentences,
    },
    preferredMode: body.preferredMode === "openai" ? "gemini" : body.preferredMode ?? "gemini",
  });

  return NextResponse.json<CorrectionRoutePayload>({
    ok: true,
    data: result,
  });
}
