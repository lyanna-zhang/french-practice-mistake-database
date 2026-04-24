"use client";

import type { ChangeEvent } from "react";
import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";

import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { MISTAKE_CATEGORIES } from "@/types/database";
import { storageService } from "@/services/storage/storage-service";

function sentenceTimestamp(value: { created_at?: string; date: string }) {
  return value.created_at ?? `${value.date}T00:00:00.000Z`;
}

export function DatabaseDebugPanel() {
  const database = useLiveQuery(() => storageService.loadDatabase(), []);
  const categoryStats = useLiveQuery(() => storageService.getMistakeCountByCategory(), []);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState<"export" | "import" | "reset" | null>(null);

  const recentSentences = useMemo(() => {
    if (!database) {
      return [];
    }

    return [...database.sentences]
      .sort((left, right) =>
        sentenceTimestamp(right).localeCompare(sentenceTimestamp(left)),
      )
      .slice(0, 10);
  }, [database]);

  const totalMistakeOccurrences = useMemo(() => {
    if (!database) {
      return 0;
    }

    return database.mistakes.reduce((sum, mistake) => sum + mistake.count, 0);
  }, [database]);

  async function handleExport() {
    setIsBusy("export");
    setError(null);

    try {
      const exported = await storageService.exportDatabase();
      setStatus(`Exported ${exported.filename} with ${exported.database.sentences.length} sentences.`);
    } catch (exportError) {
      setError(
        exportError instanceof Error ? exportError.message : "Export failed.",
      );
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

    try {
      const imported = await storageService.importDatabase(file);
      setStatus(
        `Imported database with ${imported.metadata.total_sentences} sentences and ${imported.metadata.total_mistakes} mistake patterns.`,
      );
    } catch (importError) {
      setError(
        importError instanceof Error ? importError.message : "Import failed.",
      );
    } finally {
      event.target.value = "";
      setIsBusy(null);
    }
  }

  async function handleReset() {
    if (typeof window !== "undefined") {
      const confirmed = window.confirm(
        "Reset the local singleton database? This removes imported and saved practice data.",
      );

      if (!confirmed) {
        return;
      }
    }

    setIsBusy("reset");
    setError(null);

    try {
      await storageService.resetDatabase();
      setStatus("Local singleton database reset.");
    } catch (resetError) {
      setError(
        resetError instanceof Error ? resetError.message : "Reset failed.",
      );
    } finally {
      setIsBusy(null);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Debug"
        title="Local database debug panel"
        description="Developer-only page for verifying the singleton local-first database, recent sentence writes, mistake aggregation, and import/export/reset flows."
      />

      <SectionCard className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExport}
            disabled={isBusy !== null}
            className="rounded border border-border px-3 py-2 text-sm font-medium"
          >
            {isBusy === "export" ? "Exporting..." : "Export JSON"}
          </button>

          <label className="rounded border border-border px-3 py-2 text-sm font-medium">
            <span>{isBusy === "import" ? "Importing..." : "Import JSON"}</span>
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
            className="rounded border border-border px-3 py-2 text-sm font-medium"
          >
            {isBusy === "reset" ? "Resetting..." : "Reset Database"}
          </button>
        </div>

        {status ? (
          <p className="text-sm text-success">{status}</p>
        ) : null}
        {error ? (
          <p className="text-sm text-danger">{error}</p>
        ) : null}
      </SectionCard>

      <div className="grid gap-4 md:grid-cols-3">
        <SectionCard>
          <p className="text-xs uppercase tracking-[0.28em] text-muted">Total sentences</p>
          <p className="mt-3 text-3xl font-semibold">{database?.metadata.total_sentences ?? "—"}</p>
        </SectionCard>

        <SectionCard>
          <p className="text-xs uppercase tracking-[0.28em] text-muted">Total mistakes</p>
          <p className="mt-3 text-3xl font-semibold">{database ? totalMistakeOccurrences : "—"}</p>
        </SectionCard>

        <SectionCard>
          <p className="text-xs uppercase tracking-[0.28em] text-muted">Unique mistake patterns</p>
          <p className="mt-3 text-3xl font-semibold">{database?.metadata.total_mistakes ?? "—"}</p>
        </SectionCard>
      </div>

      <SectionCard>
        <p className="text-xs uppercase tracking-[0.28em] text-muted">Review cards</p>
        <p className="mt-3 text-3xl font-semibold">{database?.review_cards.length ?? "—"}</p>
      </SectionCard>

      <SectionCard>
        <p className="text-xs uppercase tracking-[0.28em] text-muted">Category statistics</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {MISTAKE_CATEGORIES.map((category) => (
            <div key={category} className="rounded border border-border bg-background px-3 py-3">
              <p className="text-sm font-medium">{category}</p>
              <p className="mt-2 text-2xl font-semibold">
                {categoryStats ? categoryStats[category] : "—"}
              </p>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard className="space-y-4">
        <div>
          <p className="text-xs uppercase tracking-[0.28em] text-muted">Recent sentences</p>
          <h2 className="mt-2 text-lg font-semibold">Latest 10 sentence records</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-muted">
                <th className="px-3 py-2 font-medium">id</th>
                <th className="px-3 py-2 font-medium">date</th>
                <th className="px-3 py-2 font-medium">original</th>
                <th className="px-3 py-2 font-medium">corrected</th>
                <th className="px-3 py-2 font-medium">mistake_ids</th>
              </tr>
            </thead>
            <tbody>
              {recentSentences.map((sentence) => (
                <tr key={sentence.id} className="border-b border-border/70 align-top">
                  <td className="px-3 py-2 font-mono">{sentence.id}</td>
                  <td className="px-3 py-2 font-mono">{sentence.date}</td>
                  <td className="px-3 py-2">{sentence.original}</td>
                  <td className="px-3 py-2">{sentence.corrected}</td>
                  <td className="px-3 py-2 font-mono">
                    [{sentence.mistake_ids.join(", ")}]
                  </td>
                </tr>
              ))}
              {recentSentences.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-muted">
                    No sentence records yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard className="space-y-4">
        <div>
          <p className="text-xs uppercase tracking-[0.28em] text-muted">Mistakes</p>
          <h2 className="mt-2 text-lg font-semibold">Aggregated mistake patterns</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-muted">
                <th className="px-3 py-2 font-medium">wrong</th>
                <th className="px-3 py-2 font-medium">correct</th>
                <th className="px-3 py-2 font-medium">normalized_wrong</th>
                <th className="px-3 py-2 font-medium">normalized_correct</th>
                <th className="px-3 py-2 font-medium">canonical</th>
                <th className="px-3 py-2 font-medium">category</th>
                <th className="px-3 py-2 font-medium">count</th>
                <th className="px-3 py-2 font-medium">last_seen</th>
              </tr>
            </thead>
            <tbody>
              {database?.mistakes.map((mistake) => (
                <tr key={mistake.id} className="border-b border-border/70 align-top">
                  <td className="px-3 py-2">{mistake.wrong}</td>
                  <td className="px-3 py-2">{mistake.correct}</td>
                  <td className="px-3 py-2 font-mono">{mistake.normalized_wrong}</td>
                  <td className="px-3 py-2 font-mono">{mistake.normalized_correct}</td>
                  <td className="px-3 py-2 font-mono">
                    {mistake.canonical_pattern ?? "null"}
                  </td>
                  <td className="px-3 py-2">{mistake.type}</td>
                  <td className="px-3 py-2 font-mono">{mistake.count}</td>
                  <td className="px-3 py-2 font-mono">{mistake.last_seen}</td>
                </tr>
              ))}
              {database && database.mistakes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-4 text-muted">
                    No mistake patterns yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard className="space-y-4">
        <div>
          <p className="text-xs uppercase tracking-[0.28em] text-muted">Review cards</p>
          <h2 className="mt-2 text-lg font-semibold">Micro correction cards</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-muted">
                <th className="px-3 py-2 font-medium">id</th>
                <th className="px-3 py-2 font-medium">sentence_id</th>
                <th className="px-3 py-2 font-medium">mistake_id</th>
                <th className="px-3 py-2 font-medium">category</th>
                <th className="px-3 py-2 font-medium">wrong_text</th>
                <th className="px-3 py-2 font-medium">correct_text</th>
                <th className="px-3 py-2 font-medium">mastered</th>
                <th className="px-3 py-2 font-medium">streak</th>
                <th className="px-3 py-2 font-medium">last_reviewed_at</th>
              </tr>
            </thead>
            <tbody>
              {database?.review_cards.map((card) => (
                <tr key={card.id} className="border-b border-border/70 align-top">
                  <td className="px-3 py-2 font-mono">{card.id}</td>
                  <td className="px-3 py-2 font-mono">{card.sentence_id}</td>
                  <td className="px-3 py-2 font-mono">{card.mistake_id}</td>
                  <td className="px-3 py-2">{card.category}</td>
                  <td className="px-3 py-2">{card.wrong_text}</td>
                  <td className="px-3 py-2">{card.correct_text}</td>
                  <td className="px-3 py-2 font-mono">{card.is_mastered ? "true" : "false"}</td>
                  <td className="px-3 py-2 font-mono">{card.review_correct_streak}</td>
                  <td className="px-3 py-2 font-mono">{card.last_reviewed_at ?? "null"}</td>
                </tr>
              ))}
              {database && database.review_cards.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-4 text-muted">
                    No review cards yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard>
        <details>
          <summary className="cursor-pointer text-sm font-medium">
            Raw singleton database JSON
          </summary>
          <pre className="mt-4 overflow-x-auto rounded border border-border bg-background p-4 text-xs leading-6">
            {database ? JSON.stringify(database, null, 2) : "Loading..."}
          </pre>
        </details>
      </SectionCard>
    </div>
  );
}
