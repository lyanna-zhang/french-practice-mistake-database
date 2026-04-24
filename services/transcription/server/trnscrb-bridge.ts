import { execFile } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import { normalizeBridgePayload } from "@/services/transcription/server/normalize";
import type {
  ServerTranscriptionRequest,
  TranscriptionService,
} from "@/services/transcription/types";

const execFileAsync = promisify(execFile);

async function isReadable(filePath: string) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function resolveTrnscrbBin() {
  const configured = process.env.TRNSCRB_BIN;
  const candidates = [configured, "/opt/homebrew/bin/trnscrb"].filter(
    (candidate): candidate is string => Boolean(candidate),
  );

  for (const candidate of candidates) {
    if (await isReadable(candidate)) {
      return candidate;
    }
  }

  try {
    const { stdout } = await execFileAsync("which", ["trnscrb"]);
    const resolved = stdout.trim();

    if (resolved) {
      return resolved;
    }
  } catch {
    return "/opt/homebrew/bin/trnscrb";
  }

  return "/opt/homebrew/bin/trnscrb";
}

async function resolvePythonBin(trnscrbBin: string) {
  if (process.env.TRNSCRB_PYTHON) {
    return process.env.TRNSCRB_PYTHON;
  }

  const fileContents = await readFile(trnscrbBin, "utf8");
  const [shebang] = fileContents.split(/\r?\n/, 1);

  if (!shebang?.startsWith("#!")) {
    return "python3";
  }

  const rawValue = shebang.slice(2).trim();

  if (rawValue.startsWith("/usr/bin/env ")) {
    return rawValue.replace("/usr/bin/env ", "").trim();
  }

  return rawValue;
}

export const trnscrbBridgeTranscriptionService: TranscriptionService = {
  mode: "trnscrb-bridge",
  async transcribe(input: ServerTranscriptionRequest) {
    const trnscrbBin = await resolveTrnscrbBin();

    if (!(await isReadable(trnscrbBin))) {
      throw new Error(
        `Unable to find trnscrb at ${trnscrbBin}. Set TRNSCRB_BIN if it lives elsewhere.`,
      );
    }

    const pythonBin = await resolvePythonBin(trnscrbBin);
    const scriptPath = path.join(process.cwd(), "scripts", "trnscrb_bridge.py");
    const { stdout } = await execFileAsync(
      pythonBin,
      [scriptPath, input.audioFilePath, "--language", input.language ?? "fr"],
      { timeout: 45_000 },
    );

    const payload = JSON.parse(stdout) as Record<string, unknown>;
    return normalizeBridgePayload(payload, "trnscrb-bridge");
  },
};
