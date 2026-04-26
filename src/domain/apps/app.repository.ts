import type { SQLQueryBindings } from "bun:sqlite";
import { getDb } from "../../core/db/connection.ts";
import { ensureForumBoards } from "../../core/db/seed.ts";
import type { App, AppCategory, AppStatus, AppInsert, AppUpdate } from "./app.model.ts";

export class AppRepository {
  listVisible(): App[] {
    return getDb()
      .query<App, []>("SELECT * FROM apps WHERE visible = 1 ORDER BY sort_order ASC, name ASC")
      .all();
  }

  listAll(): App[] {
    return getDb()
      .query<App, []>("SELECT * FROM apps ORDER BY sort_order ASC, name ASC")
      .all();
  }

  findById(id: string): App | null {
    return getDb()
      .query<App, [string]>("SELECT * FROM apps WHERE id = ?")
      .get(id) ?? null;
  }

  findBySlug(slug: string): App | null {
    return getDb()
      .query<App, [string]>("SELECT * FROM apps WHERE slug = ?")
      .get(slug) ?? null;
  }

  insert(app: AppInsert): App {
    const db = getDb();
    db.prepare(`
      INSERT INTO apps (id, slug, name, tagline, description, category, status, icon, accent, url, github_url, pct, sort_order, visible)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      app.id, app.slug, app.name, app.tagline, app.description,
      app.category, app.status, app.icon, app.accent, app.url,
      app.github_url, app.pct, app.sort_order, app.visible
    );
    ensureForumBoards(); // auto-create board for this new app
    return this.findById(app.id)!;
  }

  update(id: string, patch: AppUpdate): App | null {
    const keys = Object.keys(patch).filter(
      (k) => patch[k as keyof AppUpdate] !== undefined
    ) as (keyof AppUpdate)[];
    if (!keys.length) return this.findById(id);

    const fields = keys.map((k) => `${k} = ?`).join(", ");
    const values: SQLQueryBindings[] = [
      ...keys.map((k) => patch[k] as SQLQueryBindings),
      id,
    ];
    getDb().prepare(`
      UPDATE apps SET ${fields}, updated_at = unixepoch() WHERE id = ?
    `).run(...values);

    return this.findById(id);
  }

  delete(id: string): void {
    getDb().prepare("UPDATE apps SET visible = 0, updated_at = unixepoch() WHERE id = ?").run(id);
  }

  hardDelete(id: string): void {
    getDb().prepare("DELETE FROM apps WHERE id = ?").run(id);
  }

  listCategories(): AppCategory[] {
    return getDb()
      .query<AppCategory, []>("SELECT * FROM categories ORDER BY label ASC")
      .all();
  }

  listStatuses(): AppStatus[] {
    return getDb()
      .query<AppStatus, []>("SELECT * FROM statuses ORDER BY id ASC")
      .all();
  }
}
