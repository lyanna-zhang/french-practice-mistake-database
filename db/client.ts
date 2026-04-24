import Dexie, { type Table } from "dexie";

import type { AppDatabaseSchema } from "@/db/schema";
import {
  PRACTICE_DATABASE_DOCUMENT_ID,
  buildDatabaseFromLegacyRecords,
} from "@/services/storage/practice-database";
import type { PracticeDatabaseDocument } from "@/types/database";
import type { AppSettings, PracticeSession, SentenceCorrection } from "@/types/practice";

class FrenchPracticeDatabase extends Dexie implements AppDatabaseSchema {
  documents!: Table<PracticeDatabaseDocument, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super("french-practice-db");

    this.version(1).stores({
      sessions: "id, type, createdAt, updatedAt",
      sentenceCorrections: "id, sessionId, sentenceIndex, sourceType, createdAt",
      settings: "id, updatedAt",
    });

    this.version(2)
      .stores({
        documents: "id, updated_at",
        settings: "id, updatedAt",
      })
      .upgrade(async (transaction) => {
        const sessions = (await transaction.table("sessions").toArray()) as PracticeSession[];
        const corrections = (await transaction
          .table("sentenceCorrections")
          .toArray()) as SentenceCorrection[];

        await transaction.table("documents").put({
          id: PRACTICE_DATABASE_DOCUMENT_ID,
          data: buildDatabaseFromLegacyRecords(sessions, corrections),
          updated_at: new Date().toISOString(),
        });
      });
  }
}

const globalScope = globalThis as typeof globalThis & {
  __frenchPracticeDb?: FrenchPracticeDatabase;
};

export const db =
  globalScope.__frenchPracticeDb ?? new FrenchPracticeDatabase();

if (!globalScope.__frenchPracticeDb) {
  globalScope.__frenchPracticeDb = db;
}
