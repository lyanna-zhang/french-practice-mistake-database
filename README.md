# French Practice MVP

A local-first Web App for practicing French output through two entry points:

- Writing practice
- Speaking practice

This repository focuses on the MVP foundation: a clean Next.js app shell, IndexedDB-backed local persistence, a modular service layer, browser recording, app-proxy transcription, and a single-user local mistake database.

## What the app does

- Lets you type French text and review sentence-by-sentence corrections
- Lets you record a short French answer in the browser
- Sends recorded audio to `POST /api/transcribe`
- Reuses an existing local `trnscrb` installation through a thin server-side bridge
- Falls back to mock transcription if the primary local path fails
- Stores one local practice database plus settings in IndexedDB
- Combines notebook and repeat practice in a single review workspace
- Supports JSON export/import/reset at the storage-service layer
- Leaves clean seams for future sync work later

## Tech stack

- Next.js 16 with App Router
- TypeScript
- Tailwind CSS v4
- Dexie + IndexedDB
- React state for local workflow state
- MediaRecorder for speaking capture
- `trnscrb` bridge for local transcription reuse
- Gemini-backed correction service with mock fallback
- Vitest + Testing Library for basic verification

## Why local-first

The app is designed for your own machine first:

- primary data lives in IndexedDB
- no Supabase, Firebase, or hosted database
- no login system
- no default cloud transcription
- speaking audio is handled transiently and is not stored by default

This keeps iteration fast, private, and easy to extend before introducing any remote sync.

## Current routes

- `/` main practice page with two entry points: Writing and Speaking
- `/review` notebook plus repeat practice in one workspace
- `/practice` redirects to `/?mode=...`
- `/notebook` redirects to `/review`
- `/settings` redirects to the inline settings section on `/`

## Core data model

The app now keeps **one user, one local database** for all long-term learning data:

```json
{
  "metadata": {
    "created_at": "2026-03-24",
    "last_backup": null,
    "total_sentences": 0,
    "total_mistakes": 0,
    "version": 1
  },
  "sentences": [],
  "mistakes": []
}
```

### `metadata`

- `created_at`
- `last_backup`
- `total_sentences`
- `total_mistakes`
- `version`

### `sentences`

- `id`
- `original`
- `corrected`
- `mistake_ids`
- `date`

The stored sentence record also keeps a few extra compatibility fields such as source type, correction metadata, and session grouping so the existing review and dashboard screens can continue working without UI changes.

### `mistakes`

- `id`
- `type`
- `wrong`
- `correct`
- `example`
- `count`
- `last_seen`

Mistakes are stored as reusable patterns, not per-sentence duplicates. If the same `wrong + correct` pair appears again, the app updates the existing mistake's `count` and `last_seen` instead of creating a new record.

### `AppSettings`

- `localWhisperEnabled`
- `localWhisperEndpoint`
- `saveAudioEnabled`
- `preferredTranscriptionMode`
- `preferredCorrectionMode`

## Speaking flow

1. Browser records audio with `MediaRecorder`
2. The app uploads audio to `POST /api/transcribe`
3. The API route writes a temporary file under the OS temp directory
4. The server-side transcription layer tries the `trnscrb` bridge first
5. The bridge derives the Python interpreter from the installed `trnscrb` script and runs `scripts/trnscrb_bridge.py`
6. That helper imports `trnscrb.transcriber.transcribe(audio_path)` and returns normalized JSON
7. The app uses the transcript for sentence splitting, correction, mistake extraction, and IndexedDB persistence
8. The temp file is deleted after processing

If the bridge path fails, the app falls back to mock transcription so the speaking workflow still runs end to end.

## Why the app uses an API proxy

The browser does not call `localhost` directly.

Instead:

- frontend always talks to `/api/transcribe`
- backend chooses the actual transcription implementation
- this keeps the client simple
- it avoids direct browser-to-localhost coupling
- it leaves room for future replacement with another local wrapper or cloud provider

## Local transcription design

The default local transcription path is intentionally thin:

- reuse your existing `trnscrb` installation
- do not spin up a new heavyweight Whisper stack by default
- keep the implementation modular and replaceable

Available transcription modes in the code:

- `trnscrb-bridge`
- `local-wrapper-http`
- `mock`
- `cloud`

Only `trnscrb-bridge` and `mock` are meaningful for this MVP. `local-wrapper-http` and `cloud` are placeholders for later.

## Configuration

The server-side bridge checks these in order:

- `TRNSCRB_BIN`
- `/opt/homebrew/bin/trnscrb`
- `which trnscrb`

The Python interpreter is resolved from the `trnscrb` shebang unless you override it with:

- `TRNSCRB_PYTHON`

Create a local env file if you want overrides:

```bash
cp .env.example .env.local
```

Example:

```bash
TRNSCRB_BIN=/opt/homebrew/bin/trnscrb
TRNSCRB_PYTHON=/opt/homebrew/Cellar/trnscrb/0.1.2/libexec/bin/python3.12
```

## Real correction with Gemini

- the browser sends writing/speaking text to `POST /api/correct`
- the server uses `GEMINI_API_KEY` and `GEMINI_CORRECTION_MODEL` to generate structured French corrections
- if Gemini correction is unavailable or fails, the app falls back to mock corrections so the workflow still runs end to end

Add these to `.env.local`:

```bash
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_CORRECTION_MODEL=gemini-2.5-flash
```

## What is mock today

- speaking falls back to mock transcript if the local bridge fails
- correction falls back to mock output if the Gemini correction path is unavailable
- review currently reuses saved corrections for manual repeat practice rather than a full spaced-repetition algorithm
- export/import/reset exist in the storage layer but are not wired to dedicated UI controls yet

## Run locally

This environment was scaffolded with `npm` because `pnpm` was not available on the machine at setup time.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

```bash
npm run dev
npm run lint
npm run test
npm run build
```

## Project structure

```text
app/
components/
db/
lib/
scripts/
services/
types/
tests/
```

Key areas:

- `services/session/` orchestrates writing and speaking flows
- `services/transcription/` contains client/server transcription abstractions
- `services/correction/` contains the mock correction service
- `services/storage/` owns the singleton practice database, import/export, reset, and derived statistics
- `scripts/trnscrb_bridge.py` is the thin Python helper that reuses `trnscrb`

## Future extension points

- mistake notebook records
- review scheduling and spaced repetition
- Notion sync
- optional standalone local transcription wrapper service
- real AI correction provider

The goal of this MVP is not to finish those features now, but to make sure the app structure and data flow are already ready for them.
