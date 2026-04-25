import { getDb } from "../../core/db/connection.ts";

export function handleAIUsage(req: Request, urlPath: string): Response {
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);

  const url  = new URL(req.url);
  const days = parseInt(url.searchParams.get("days") ?? "7", 10);

  if (urlPath === "/api/ai/usage" || urlPath === "/api/ai/usage/") {
    return json(getSummary(days));
  }
  if (urlPath === "/api/ai/usage/cost") {
    return json(getCostBreakdown(days));
  }
  if (urlPath === "/api/ai/usage/latency") {
    return json(getLatency(days));
  }
  if (urlPath === "/api/ai/usage/escalations") {
    return json(getEscalations(days));
  }

  return json({ error: "Not found" }, 404);
}

function getSummary(days: number) {
  return getDb().query<Record<string, unknown>, [number]>(`
    SELECT
      COUNT(*)                               as total_calls,
      SUM(cost_usd)                          as total_cost,
      SUM(CASE WHEN escalated = 1 THEN 1 ELSE 0 END) as escalations,
      AVG(latency_ms)                        as avg_latency_ms,
      SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END)   as successes
    FROM ai_usage_log
    WHERE ts >= strftime('%s', 'now', '-' || ? || ' days')
  `).get(days);
}

function getCostBreakdown(days: number) {
  return getDb().query<Record<string, unknown>, [number]>(`
    SELECT
      provider_used,
      model_used,
      COUNT(*)        as calls,
      SUM(cost_usd)   as total_cost,
      SUM(tokens_in)  as total_tokens_in,
      SUM(tokens_out) as total_tokens_out
    FROM ai_usage_log
    WHERE ts >= strftime('%s', 'now', '-' || ? || ' days')
    GROUP BY provider_used, model_used
    ORDER BY total_cost DESC
  `).all(days);
}

function getLatency(days: number) {
  return getDb().query<Record<string, unknown>, [number]>(`
    SELECT
      provider_used,
      model_used,
      COUNT(*)            as calls,
      AVG(latency_ms)     as avg_ms,
      MIN(latency_ms)     as min_ms,
      MAX(latency_ms)     as max_ms
    FROM ai_usage_log
    WHERE success = 1
      AND ts >= strftime('%s', 'now', '-' || ? || ' days')
    GROUP BY provider_used, model_used
  `).all(days);
}

function getEscalations(days: number) {
  return getDb().query<Record<string, unknown>, [number]>(`
    SELECT
      operation,
      COUNT(*)                                                  as total,
      SUM(CASE WHEN escalated = 1 THEN 1 ELSE 0 END)           as escalations,
      ROUND(100.0 * SUM(CASE WHEN escalated = 1 THEN 1 ELSE 0 END) / COUNT(*), 1) as escalation_pct
    FROM ai_usage_log
    WHERE ts >= strftime('%s', 'now', '-' || ? || ' days')
    GROUP BY operation
    ORDER BY escalations DESC
  `).all(days);
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
