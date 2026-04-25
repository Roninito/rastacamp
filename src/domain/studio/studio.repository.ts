import { getDb } from "../../core/db/connection.ts";

export class StudioRepository {
  getAll(): Record<string, string> {
    const rows = getDb()
      .query<{ key: string; value: string }, []>("SELECT key, value FROM studio_meta")
      .all();
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  get(key: string): string | null {
    return getDb()
      .query<{ value: string }, [string]>("SELECT value FROM studio_meta WHERE key = ?")
      .get(key)?.value ?? null;
  }

  set(key: string, value: string): void {
    getDb().prepare(`
      INSERT INTO studio_meta (key, value, updated_at)
      VALUES (?, ?, unixepoch())
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = unixepoch()
    `).run(key, value);
  }

  setMany(entries: Record<string, string>): void {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT INTO studio_meta (key, value, updated_at)
      VALUES (?, ?, unixepoch())
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = unixepoch()
    `);
    for (const [key, value] of Object.entries(entries)) {
      stmt.run(key, value);
    }
  }
}
