import type { Table } from "dexie";

import type { PracticeDatabaseDocument } from "@/types/database";
import type { AppSettings } from "@/types/practice";

export interface AppDatabaseSchema {
  documents: Table<PracticeDatabaseDocument, string>;
  settings: Table<AppSettings, string>;
}
