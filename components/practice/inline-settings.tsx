"use client";

import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronDown, Save } from "lucide-react";
import { toast } from "sonner";

import {
  getTranscriptionModeOptions,
  isSelectableTranscriptionMode,
} from "@/lib/transcription-mode-options";
import { storageService } from "@/services/storage/storage-service";
import type { AppSettings } from "@/types/practice";

export function InlineSettings({
  defaultOpen = false,
}: {
  defaultOpen?: boolean;
}) {
  const settings = useLiveQuery(() => storageService.getSettings(), []);
  const [draft, setDraft] = useState<AppSettings | null>(null);
  const [open, setOpen] = useState(defaultOpen);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (settings) {
      setDraft(settings);
    }
  }, [settings]);

  useEffect(() => {
    if (defaultOpen) {
      setOpen(true);
    }
  }, [defaultOpen]);

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!draft) {
      return;
    }

    setIsSaving(true);

    try {
      await storageService.saveSettings(draft);
      toast.success("Local settings saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save settings.");
    } finally {
      setIsSaving(false);
    }
  }

  const transcriptionModeOptions = draft
    ? getTranscriptionModeOptions(draft.preferredTranscriptionMode)
    : [];
  const usingLegacyTranscriptionMode = draft
    ? !isSelectableTranscriptionMode(draft.preferredTranscriptionMode)
    : false;

  return (
    <section className="workspace-surface p-4" id="settings">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <div>
          <p className="workspace-kicker">Settings</p>
          <h2 className="mt-1 text-base font-semibold text-foreground">
            Transcription and correction controls
          </h2>
        </div>
        <ChevronDown
          className={`h-4 w-4 text-text-secondary transition ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open ? (
        draft ? (
          <form className="mt-4 grid gap-3 border-t border-rule pt-4 md:grid-cols-2" onSubmit={handleSave}>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-foreground">
                Local transcription
              </span>
              <select
                value={draft.localWhisperEnabled ? "enabled" : "disabled"}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    localWhisperEnabled: event.target.value === "enabled",
                  })
                }
                className="workspace-field px-3 py-2.5 text-sm outline-none"
              >
                <option value="enabled">Enabled</option>
                <option value="disabled">Disabled</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-foreground">
                Transcription mode
              </span>
              <select
                value={draft.preferredTranscriptionMode}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    preferredTranscriptionMode:
                      event.target.value as AppSettings["preferredTranscriptionMode"],
                  })
                }
                className="workspace-field px-3 py-2.5 text-sm outline-none"
              >
                {transcriptionModeOptions.map((option) => (
                  <option
                    key={option.value}
                    value={option.value}
                    disabled={"disabled" in option ? option.disabled : undefined}
                  >
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block md:col-span-2">
              <span className="mb-2 block text-sm font-medium text-foreground">Endpoint</span>
              <input
                type="url"
                value={draft.localWhisperEndpoint}
                onChange={(event) =>
                  setDraft({ ...draft, localWhisperEndpoint: event.target.value })
                }
                className="workspace-field px-3 py-2.5 text-sm outline-none"
                placeholder="http://127.0.0.1:8178/transcribe"
              />
            </label>

            <label className="block md:col-span-2">
              <span className="mb-2 block text-sm font-medium text-foreground">
                Correction mode
              </span>
              <select
                value={draft.preferredCorrectionMode}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    preferredCorrectionMode:
                      event.target.value as AppSettings["preferredCorrectionMode"],
                  })
                }
                className="workspace-field px-3 py-2.5 text-sm outline-none"
              >
                <option value="gemini">gemini</option>
                <option value="mock">mock</option>
              </select>
            </label>

            <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-4">
              <p className="text-sm leading-6 text-text-secondary">
                {usingLegacyTranscriptionMode
                  ? "A legacy transcription mode is currently saved. Switch to the local bridge or mock transcript before launch."
                  : "Audio is still temporary only. Real correction uses the server-side Gemini key and falls back to mock if unavailable."}
              </p>
              <button
                type="submit"
                disabled={isSaving}
                className="workspace-button-primary inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {isSaving ? "Saving…" : "Save"}
              </button>
            </div>
          </form>
        ) : (
          <p className="mt-4 border-t border-rule pt-4 text-sm text-text-secondary">
            Loading local settings…
          </p>
        )
      ) : null}
    </section>
  );
}
