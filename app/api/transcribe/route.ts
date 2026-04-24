import os from "node:os";
import path from "node:path";
import { mkdtemp, rm, writeFile } from "node:fs/promises";

import { NextResponse } from "next/server";

import { transcribeWithFallback } from "@/services/transcription/server";
import type { TranscriptionRoutePayload } from "@/services/transcription/types";
import type { TranscriptionMode } from "@/types/practice";

export const runtime = "nodejs";

function isTranscriptionMode(value: string): value is TranscriptionMode {
  return ["trnscrb-bridge", "local-wrapper-http", "mock", "cloud"].includes(value);
}

function getFileExtension(file: File) {
  if (file.name.includes(".")) {
    return file.name.slice(file.name.lastIndexOf("."));
  }

  if (file.type.includes("mp4")) {
    return ".mp4";
  }

  return ".webm";
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const audio = formData.get("audio");

  if (!(audio instanceof File)) {
    return NextResponse.json<TranscriptionRoutePayload>(
      {
        ok: false,
        data: {
          text: "",
          segments: [],
          engine: "none",
          mode: "mock",
          fallbackUsed: false,
          error: "Missing audio upload.",
        },
      },
      { status: 400 },
    );
  }

  const tempDir = await mkdtemp(path.join(os.tmpdir(), "french-practice-"));
  const tempFilePath = path.join(tempDir, `recording${getFileExtension(audio)}`);

  try {
    const bytes = Buffer.from(await audio.arrayBuffer());
    await writeFile(tempFilePath, bytes);

    const preferredModeRaw = formData.get("preferredMode");
    const endpoint = formData.get("endpoint");
    const languageRaw = formData.get("language");
    const preferredMode =
      typeof preferredModeRaw === "string" && isTranscriptionMode(preferredModeRaw)
        ? preferredModeRaw
        : "trnscrb-bridge";
    const localWhisperEnabled = formData.get("localWhisperEnabled") !== "false";
    const language = typeof languageRaw === "string" ? languageRaw : "fr";

    const result = await transcribeWithFallback({
      audioFilePath: tempFilePath,
      preferredMode,
      endpoint: typeof endpoint === "string" ? endpoint : undefined,
      localWhisperEnabled,
      language,
    });

    return NextResponse.json<TranscriptionRoutePayload>({
      ok: true,
      data: result,
    });
  } catch (error) {
    return NextResponse.json<TranscriptionRoutePayload>(
      {
        ok: false,
        data: {
          text: "",
          segments: [],
          engine: "api-route",
          mode: "mock",
          fallbackUsed: false,
          error: error instanceof Error ? error.message : "Unable to process upload.",
        },
      },
      { status: 500 },
    );
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}
