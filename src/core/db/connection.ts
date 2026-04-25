import { Database } from "bun:sqlite";
import { runMigrations } from "./schema.ts";
import { join } from "path";
import { existsSync } from "fs";

let _db: Database | null = null;
let _dbPath: string | null = null;

export function getDb(): Database {
  const dbPath = process.env.DB_PATH ?? join(process.cwd(), "rastacamp.db");

  if (_db && _dbPath && !existsSync(_dbPath)) {
    try { _db.close(); } catch { /* already broken */ }
    _db = null;
  }

  if (_db) return _db;

  _dbPath = dbPath;
  _db = new Database(dbPath, { create: true });
  _db.exec("PRAGMA journal_mode = WAL;");
  _db.exec("PRAGMA foreign_keys = ON;");
  runMigrations(_db);
  return _db;
}

export function closeDb(): void {
  if (_db) {
    _db.close();
    _db = null;
  }
}
