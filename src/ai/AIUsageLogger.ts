import { getDb } from "../core/db/connection.ts";
import { randomUUID } from "crypto";

interface UsageEntry {
  operation:     string;
  agent_id?:     string;
  provider_used: string;
  model_used:    string;
  tokens_in?:    number;
  tokens_out?:   number;
  latency_ms?:   number;
  cost_usd?:     number;
  escalated?:    boolean;
  success?:      boolean;
  error?:        string;
}

export const aiUsageLogger = {
  log(entry: UsageEntry): void {
    // Fire-and-forget — never blocks the caller
    queueMicrotask(() => {
      try {
        getDb().prepare(`
          INSERT INTO ai_usage_log
            (id, operation, agent_id, provider_used, model_used, tokens_in, tokens_out, latency_ms, cost_usd, escalated, success, error)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          randomUUID(),
          entry.operation,
          entry.agent_id     ?? "*",
          entry.provider_used,
          entry.model_used,
          entry.tokens_in    ?? 0,
          entry.tokens_out   ?? 0,
          entry.latency_ms   ?? null,
          entry.cost_usd     ?? 0,
          entry.escalated    ? 1 : 0,
          entry.success      !== false ? 1 : 0,
          entry.error        ?? null
        );
      } catch { /* usage logging must never crash the app */ }
    });
  },
};
