"use client";

import type { ChangeEvent } from "react";
import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Database, HardDriveDownload, RotateCcw, Save, Upload } from "lucide-react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatusBanner } from "@/components/shared/status-banner";
import {
  getTranscriptionModeOptions,
  isSelectableTranscriptionMode,
} from "@/lib/transcription-mode-options";
import { storageService } from "@/services/storage/storage-service";
import type { AppSettings } from "@/types/practice";

export function SettingsPanel() {
  const settings = useLiveQuery(() => storageService.getSettings(), []);
  const stats = useLiveQuery(() => storageService.getStorageStats(), []);
  const [draft, setDraft] = useState<AppSettings | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState<"export" | "import" | "reset" | null>(null);

  useEffect(() => {
    if (settings) {
      setDraft(settings);
    }
  }, [settings]);

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!draft) {
      return;
    }

    setIsSaving(true);
    setError(null);
    setStatus(null);
    try {
      await storageService.saveSettings(draft);
      setStatus("Settings saved.");
      toast.success("Settings saved.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to save settings.";
      setError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleExport() {
    setIsBusy("export");
    setError(null);
    setStatus(null);

    try {
      await storageService.exportDatabase();
      setStatus("Database exported.");
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "Export failed.");
    } finally {
      setIsBusy(null);
    }
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    setIsBusy("import");
    setError(null);
    setStatus(null);

    try {
      await storageService.importDatabase(file);
      setStatus("Database imported.");
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "Import failed.");
    } finally {
      event.target.value = "";
      setIsBusy(null);
    }
  }

  async function handleReset() {
    if (typeof window !== "undefined") {
      const confirmed = window.confirm(
        "Reset the local database? This removes all saved sentences, mistakes, and review cards.",
      );

      if (!confirmed) {
        return;
      }
    }

    setIsBusy("reset");
    setError(null);
    setStatus(null);

    try {
      await storageService.resetDatabase();
      setStatus("Database reset.");
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : "Reset failed.");
    } finally {
      setIsBusy(null);
    }
  }

  if (!draft) {
    return (
      <EmptyState
        icon={Database}
        title="Loading settings"
        description="Preparing local settings."
      />
    );
  }

  const transcriptionModeOptions = getTranscriptionModeOptions(
    draft.preferredTranscriptionMode,
  );
  const usingLegacyTranscriptionMode = !isSelectableTranscriptionMode(
    draft.preferredTranscriptionMode,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Settings"
        title="Settings"
        description="Transcription and local data."
      />

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <SectionCard className="space-y-5">
          <form className="space-y-5" onSubmit={handleSave}>
            <div>
              <p className="workspace-kicker">Transcription</p>
              <h2 className="mt-1 text-lg font-semibold text-foreground">Correction flow</h2>
            </div>

            <label className="flex items-start justify-between gap-4 rounded-2xl border border-rule bg-surface-subtle/55 px-4 py-4">
              <div>
                <p className="text-sm font-semibold text-foreground">Local transcription</p>
              </div>
              <input
                type="checkbox"
                checked={draft.localWhisperEnabled}
                onChange={(event) =>
                  setDraft({ ...draft, localWhisperEnabled: event.target.checked })
                }
                className="mt-1 h-5 w-5 rounded border-rule accent-[var(--accent)]"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-foreground">Mode</span>
              <select
                value={draft.preferredTranscriptionMode}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    preferredTranscriptionMode:
                      event.target.value as AppSettings["preferredTranscriptionMode"],
                  })
                }
                className="workspace-field px-4 py-3 text-sm outline-none"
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

            {usingLegacyTranscriptionMode ? (
              <StatusBanner
                tone="warning"
                title="Legacy transcription mode selected"
                description="This saved mode is kept for compatibility, but only the local bridge and mock transcript options are supported for launch."
              />
            ) : null}

            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-foreground">Endpoint</span>
              <input
                type="url"
                value={draft.localWhisperEndpoint}
                onChange={(event) =>
                  setDraft({ ...draft, localWhisperEndpoint: event.target.value })
                }
                className="workspace-field px-4 py-3 text-sm outline-none"
                placeholder="http://127.0.0.1:8178/transcribe"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-foreground">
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
                className="workspace-field px-4 py-3 text-sm outline-none"
              >
                <option value="gemini">gemini</option>
                <option value="mock">mock</option>
              </select>
            </label>

            <StatusBanner
              tone="info"
              title="Audio is temporary"
              description="Only transcript text, corrections, and session data are saved."
            />

            <button
              type="submit"
              disabled={isSaving}
              className="workspace-button-primary inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {isSaving ? "Saving…" : "Save"}
            </button>
          </form>
        </SectionCard>

        <div className="space-y-6">
          <SectionCard className="space-y-4">
            <div>
              <p className="workspace-kicker">Local data</p>
              <h2 className="mt-1 text-lg font-semibold text-foreground">Storage</h2>
            </div>

            <div className="border-t border-rule">
              <div className="workspace-table-row flex items-center justify-between gap-4 py-3">
                <p className="text-sm font-medium text-foreground">Sessions</p>
                <p className="text-base font-semibold tabular-nums text-foreground">
                  {stats?.sessionCount ?? "—"}
                </p>
              </div>
              <div className="workspace-table-row flex items-center justify-between gap-4 py-3">
                <p className="text-sm font-medium text-foreground">Corrections</p>
                <p className="text-base font-semibold tabular-nums text-foreground">
                  {stats?.correctionCount ?? "—"}
                </p>
              </div>
            </div>
          </SectionCard>

          <SectionCard className="space-y-4">
            <div>
              <p className="workspace-kicker">Data</p>
              <h2 className="mt-1 text-lg font-semibold text-foreground">Import / export</h2>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleExport}
                disabled={isBusy !== null}
                className="workspace-button-secondary inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60"
              >
                <HardDriveDownload className="h-4 w-4" />
                {isBusy === "export" ? "Exporting…" : "Export"}
              </button>

              <label className="workspace-button-secondary inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium">
                <Upload className="h-4 w-4" />
                <span>{isBusy === "import" ? "Importing…" : "Import"}</span>
                <input
                  type="file"
                  accept="application/json"
                  onChange={handleImport}
                  disabled={isBusy !== null}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={handleReset}
                disabled={isBusy !== null}
                className="workspace-button-secondary inline-flex min-h-10 items-center gap-2 px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RotateCcw className="h-4 w-4" />
                {isBusy === "reset" ? "Resetting…" : "Reset"}
              </button>
            </div>

            {status ? <p className="text-sm text-success">{status}</p> : null}
            {error ? <p className="text-sm text-danger">{error}</p> : null}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
