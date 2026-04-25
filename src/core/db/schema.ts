import type { Database } from "bun:sqlite";

export function runMigrations(db: Database): void {
  db.exec(`
    -- ─── Categories ───────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS categories (
      id     TEXT PRIMARY KEY,
      label  TEXT NOT NULL,
      icon   TEXT DEFAULT '',
      color  TEXT DEFAULT '#F5C518'
    );

    -- ─── Statuses ─────────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS statuses (
      id          TEXT PRIMARY KEY,
      label       TEXT NOT NULL,
      color       TEXT NOT NULL,
      badge_style TEXT DEFAULT 'outline'
    );

    -- ─── Apps ─────────────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS apps (
      id           TEXT PRIMARY KEY,
      slug         TEXT UNIQUE NOT NULL,
      name         TEXT NOT NULL,
      tagline      TEXT DEFAULT '',
      description  TEXT DEFAULT '',
      category     TEXT NOT NULL,
      status       TEXT NOT NULL DEFAULT 'concept',
      icon         TEXT DEFAULT '📦',
      accent       TEXT DEFAULT '#F5C518',
      url          TEXT DEFAULT '',
      github_url   TEXT DEFAULT '',
      pct          INTEGER DEFAULT 0,
      sort_order   INTEGER DEFAULT 999,
      visible      INTEGER DEFAULT 1,
      created_at   INTEGER DEFAULT (unixepoch()),
      updated_at   INTEGER DEFAULT (unixepoch())
    );

    -- ─── Studio Metadata ──────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS studio_meta (
      key        TEXT PRIMARY KEY,
      value      TEXT NOT NULL,
      updated_at INTEGER DEFAULT (unixepoch())
    );

    -- ─── Admin Sessions ───────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS sessions (
      token      TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL,
      created_at INTEGER DEFAULT (unixepoch())
    );

    -- ─── AI: Providers ────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS ai_providers (
      id           TEXT PRIMARY KEY,
      url          TEXT NOT NULL,
      available    INTEGER DEFAULT 0,
      latency_ms   INTEGER,
      error        TEXT,
      last_checked INTEGER
    );

    -- ─── AI: Models ───────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS ai_models (
      id          TEXT PRIMARY KEY,
      provider_id TEXT NOT NULL REFERENCES ai_providers(id),
      name        TEXT NOT NULL,
      family      TEXT DEFAULT 'unknown',
      size_gb     REAL DEFAULT 0,
      context_len INTEGER DEFAULT 4096,
      tier        INTEGER DEFAULT 1
    );

    -- ─── AI: Routing Config ───────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS ai_routing_config (
      id            TEXT PRIMARY KEY,
      operation     TEXT NOT NULL,
      agent_id      TEXT DEFAULT '*',
      provider_id   TEXT NOT NULL,
      model_id      TEXT NOT NULL,
      fallback_provider_id TEXT,
      fallback_model_id    TEXT,
      updated_at    INTEGER DEFAULT (unixepoch()),
      UNIQUE(operation, agent_id)
    );

    -- ─── AI: Usage Log ────────────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS ai_usage_log (
      id            TEXT PRIMARY KEY,
      ts            INTEGER DEFAULT (unixepoch()),
      operation     TEXT NOT NULL,
      agent_id      TEXT DEFAULT '*',
      provider_used TEXT NOT NULL,
      model_used    TEXT NOT NULL,
      tokens_in     INTEGER DEFAULT 0,
      tokens_out    INTEGER DEFAULT 0,
      latency_ms    INTEGER,
      cost_usd      REAL DEFAULT 0,
      escalated     INTEGER DEFAULT 0,
      success       INTEGER DEFAULT 1,
      error         TEXT
    );

    -- ─── Indexes ──────────────────────────────────────────────────────────────
    CREATE INDEX IF NOT EXISTS idx_apps_category   ON apps(category);
    CREATE INDEX IF NOT EXISTS idx_apps_status     ON apps(status);
    CREATE INDEX IF NOT EXISTS idx_apps_sort       ON apps(sort_order);
    CREATE INDEX IF NOT EXISTS idx_ai_usage_ts     ON ai_usage_log(ts);
    CREATE INDEX IF NOT EXISTS idx_ai_usage_op     ON ai_usage_log(operation);
    CREATE INDEX IF NOT EXISTS idx_ai_usage_prov   ON ai_usage_log(provider_used);
  `);
}
