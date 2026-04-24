#!/usr/bin/env python3
import argparse
import json
import sys
import time
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("audio_path")
    parser.add_argument("--language", default="fr")
    args = parser.parse_args()

    audio_path = Path(args.audio_path)
    if not audio_path.exists():
        print(json.dumps({"error": f"Audio file not found: {audio_path}"}))
        return 1

    start = time.time()

    try:
        from trnscrb.transcriber import transcribe
    except Exception as exc:  # pragma: no cover - exercised through Node fallback
        print(json.dumps({"error": f"Unable to import trnscrb: {exc}"}))
        return 1

    try:
        segments = transcribe(audio_path)
    except Exception as exc:  # pragma: no cover - exercised through Node fallback
        print(json.dumps({"error": f"Transcription failed: {exc}"}))
        return 1

    text = " ".join(
        segment.get("text", "").strip()
        for segment in segments
        if segment.get("text", "").strip()
    )

    payload = {
        "text": text,
        "segments": segments,
        "engine": "trnscrb/faster-whisper",
        "durationMs": int((time.time() - start) * 1000),
    }
    print(json.dumps(payload))
    return 0


if __name__ == "__main__":
    sys.exit(main())
