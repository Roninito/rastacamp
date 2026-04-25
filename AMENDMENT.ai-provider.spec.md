# AMENDMENT.ai-provider.spec.md
## AI Provider & Model Management — Specification Amendment

**Amends:** `SPEC.md` — RastaCamp Studio OS Master Specification  
**Amendment ID:** AI-PROVIDER-001  
**Status:** Approved · Ready for Implementation  
**Target Phase:** Phase 2 (alongside admin panel UI)  
**Author:** Leerie

---

## Amendment Summary

This amendment specifies a **unified AI provider management system** for the RastaCamp
studio. The system auto-detects Ollama and LM Studio on the local network, uses local
models as the primary execution layer, and escalates to Anthropic for finalization,
heavy reasoning, and quality-gated output.

**Three-tier model:**
```
TIER 1 — Fast Local (Ollama)       → drafts, classification, routing decisions
TIER 2 — Quality Local (Ollama)    → structured generation, analysis, planning
TIER 3 — Anthropic (Cloud)         → finalization, heavy thinking, output review
```

**Key decisions locked in:**
- Routing is **configurable from admin panel per agent + per operation type**
- Fallback is **configurable per operation** — some ops auto-escalate, some fail loudly
- Model selection is **unified picker across all providers** in admin panel
- Observability is **all three**: cost, latency, and escalation quality scores

---

## Table of Contents

1. [Provider Architecture](#1-provider-architecture)
2. [Auto-Detection](#2-auto-detection)
3. [Routing Logic](#3-routing-logic)
4. [The ModelRouter — Core Pattern](#4-the-modelrouter--core-pattern)
5. [Fallback Chain](#5-fallback-chain)
6. [Provider Interface — SOLID Compliance](#6-provider-interface--solid-compliance)
7. [Database Schema Additions](#7-database-schema-additions)
8. [Admin Panel — Provider Management UI](#8-admin-panel--provider-management-ui)
9. [Observability — Cost, Latency, Escalations](#9-observability--cost-latency-escalations)
10. [Per-Agent Configuration](#10-per-agent-configuration)
11. [Operation Type Registry](#11-operation-type-registry)
12. [File Structure Additions](#12-file-structure-additions)
13. [Implementation Checklist](#13-implementation-checklist)

---

## 1. Provider Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    ModelRouter                              │
│                                                             │
│  operation_type + agent_id → provider + model              │
│                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │  TIER 1      │  │  TIER 2      │  │  TIER 3          │  │
│  │  Ollama      │  │  Ollama      │  │  Anthropic       │  │
│  │  Fast Local  │  │  Quality     │  │  Cloud           │  │
│  │              │  │  Local       │  │                  │  │
│  │ llama3.2:3b  │  │ llama3.1:8b  │  │ claude-sonnet-4  │  │
│  │ qwen2.5:3b   │  │ qwen2.5:14b  │  │ claude-opus-4    │  │
│  │ phi3.5:mini  │  │ mistral:7b   │  │                  │  │
│  │              │  │              │  │                  │  │
│  │ ~50ms        │  │ ~300ms       │  │ ~2-8s            │  │
│  │ $0/token     │  │ $0/token     │  │ $0.003/1k tokens │  │
│  └──────────────┘  └──────────────┘  └──────────────────┘  │
│         │                │                    │             │
│         └────────────────┴─────── fallback ───┘             │
└─────────────────────────────────────────────────────────────┘

LM Studio detected separately:
  └─ Available as an alternative to Ollama Tier 1/2
  └─ Used when Ollama not running (dev machines with LM Studio)
  └─ OpenAI-compatible API on localhost:1234
```

### Provider Priority at Launch

| Provider | Default Role | URL | Detection |
|----------|-------------|-----|-----------|
| Ollama | Tier 1 + Tier 2 (primary local) | `http://localhost:11434` | Auto (health check) |
| LM Studio | Tier 1 + Tier 2 (fallback local) | `http://localhost:1234` | Auto (OpenAI API ping) |
| Anthropic | Tier 3 (finalization only) | `https://api.anthropic.com` | API key in env |

---

## 2. Auto-Detection

The system runs provider detection on startup and every 60 seconds in a background cron.
No manual configuration required — providers appear in the admin panel automatically.

### Detection Logic

```typescript
// src/ai/detector.ts

interface ProviderStatus {
  id:           string;              // "ollama" | "lmstudio" | "anthropic"
  available:    boolean;
  url:          string;
  models:       DetectedModel[];
  latency_ms:   number | null;
  last_checked: Date;
  error?:       string;
}

interface DetectedModel {
  id:       string;    // e.g. "llama3.2:3b", "mistral:7b"
  name:     string;    // human label
  size_gb:  number;
  family:   string;    // "llama" | "mistral" | "phi" | "qwen" | "gemma" | etc
  context:  number;    // context window in tokens
}

class ProviderDetector {
  async detectOllama(): Promise<ProviderStatus> {
    const url = process.env.OLLAMA_URL ?? "http://localhost:11434";
    const start = Date.now();
    try {
      const res = await fetch(`${url}/api/tags`, {
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json() as { models: OllamaModel[] };
      return {
        id:        "ollama",
        available: true,
        url,
        latency_ms: Date.now() - start,
        models: data.models.map(m => ({
          id:      m.name,
          name:    m.name,
          size_gb: m.size / 1e9,
          family:  m.details?.family ?? "unknown",
          context: m.details?.parameter_size
            ? estimateContext(m.details.parameter_size) : 4096,
        })),
        last_checked: new Date(),
      };
    } catch (err) {
      return {
        id: "ollama", available: false, url, models: [],
        latency_ms: null, last_checked: new Date(),
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async detectLMStudio(): Promise<ProviderStatus> {
    // LM Studio exposes OpenAI-compatible API on :1234
    const url = process.env.LMSTUDIO_URL ?? "http://localhost:1234";
    const start = Date.now();
    try {
      const res = await fetch(`${url}/v1/models`, {
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json() as { data: { id: string }[] };
      return {
        id:        "lmstudio",
        available: true,
        url,
        latency_ms: Date.now() - start,
        models: data.data.map(m => ({
          id:      m.id,
          name:    m.id,
          size_gb: 0,          // LM Studio doesn't expose size
          family:  inferFamily(m.id),
          context: 4096,       // default; update if model exposes it
        })),
        last_checked: new Date(),
      };
    } catch (err) {
      return {
        id: "lmstudio", available: false, url, models: [],
        latency_ms: null, last_checked: new Date(),
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async detectAnthropic(): Promise<ProviderStatus> {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return {
        id: "anthropic", available: false,
        url: "https://api.anthropic.com", models: [],
        latency_ms: null, last_checked: new Date(),
        error: "ANTHROPIC_API_KEY not set",
      };
    }
    // Anthropic has no /models endpoint — we declare them statically
    return {
      id:        "anthropic",
      available: true,
      url:       "https://api.anthropic.com",
      latency_ms: null,  // checked on first real call
      models: [
        { id: "claude-haiku-4-5-20251001",  name: "Claude Haiku 4.5",  size_gb: 0, family: "claude", context: 200000 },
        { id: "claude-sonnet-4-20250514",   name: "Claude Sonnet 4",   size_gb: 0, family: "claude", context: 200000 },
        { id: "claude-opus-4-20250514",     name: "Claude Opus 4",     size_gb: 0, family: "claude", context: 200000 },
      ],
      last_checked: new Date(),
    };
  }

  async detectAll(): Promise<ProviderStatus[]> {
    return Promise.all([
      this.detectOllama(),
      this.detectLMStudio(),
      this.detectAnthropic(),
    ]);
  }
}

// Helper — infer context from parameter count string (e.g. "7B", "70B")
function estimateContext(paramSize: string): number {
  const n = parseFloat(paramSize);
  if (n >= 70) return 128000;
  if (n >= 13) return 32000;
  return 8192;
}

function inferFamily(modelId: string): string {
  const id = modelId.toLowerCase();
  if (id.includes("llama")) return "llama";
  if (id.includes("mistral") || id.includes("mixtral")) return "mistral";
  if (id.includes("phi")) return "phi";
  if (id.includes("qwen")) return "qwen";
  if (id.includes("gemma")) return "gemma";
  return "unknown";
}
```

### Startup Sequence

```typescript
// In server.ts — after DB init, before serving requests
const detector = new ProviderDetector();
const statuses  = await detector.detectAll();

// Store detected state in memory (not DB — ephemeral)
providerRegistry.update(statuses);

// Log summary to #ops chat
const summary = statuses.map(s =>
  `${s.id}: ${s.available ? `✓ (${s.models.length} models)` : `✗ ${s.error}`}`
).join(", ");
chatBroadcaster.broadcastSystem("ops",
  `AI providers detected: ${summary}`);

// Bun.cron — re-detect every 60s (handles Ollama starting/stopping)
Bun.cron("* * * * *", async () => {
  const updated = await detector.detectAll();
  providerRegistry.update(updated);
});
```

---

## 3. Routing Logic

Routing is determined by **two coordinates**: `operation_type` and `agent_id`.
The admin panel lets you configure the provider + model for each combination.
Defaults are set at startup from the `ai_routing_config` table.

### Operation Types (Full Registry)

```typescript
type OperationType =
  // Fast operations — Tier 1 by default
  | "classify"         // is this text X or Y?
  | "extract"          // pull structured data from text
  | "embed"            // vector embedding (future)
  | "summarize_short"  // 1-2 sentence summary
  | "route"            // which agent/tool should handle this?
  | "score"            // rate/rank a set of items
  | "detect_intent"    // what does the user want?

  // Quality operations — Tier 2 by default
  | "draft"            // generate first-pass content
  | "analyze"          // deeper analysis, structured output
  | "plan"             // break task into steps
  | "search_augment"   // RAG synthesis
  | "code_review"      // read code, identify issues
  | "diff_summary"     // summarize a code diff

  // Finalization — Tier 3 (Anthropic) by default
  | "finalize"         // final pass, quality gate
  | "reason"           // complex multi-step reasoning
  | "generate_code"    // write production code
  | "generate_page"    // Claude page generator
  | "review_output"    // is this output good enough to ship?
  | "heavy_analysis"   // deep architectural analysis
  | "write_spec"       // produce formal spec document
  | "persona_generate" // PersonaAPI character generation
  | "curriculum_plan"  // Dojo learning path generation
```

### Default Routing Table

```typescript
// src/ai/defaults.ts
// These are the seed values for ai_routing_config in the DB.
// All are overridable from the admin panel.

export const DEFAULT_ROUTING: RoutingRule[] = [
  // ── Tier 1 (Fast Local — Ollama) ───────────────────────
  { operation: "classify",       tier: 1, provider: "ollama", model: "llama3.2:3b",  fallback: "anthropic" },
  { operation: "extract",        tier: 1, provider: "ollama", model: "llama3.2:3b",  fallback: "anthropic" },
  { operation: "summarize_short",tier: 1, provider: "ollama", model: "llama3.2:3b",  fallback: "anthropic" },
  { operation: "route",          tier: 1, provider: "ollama", model: "llama3.2:3b",  fallback: null },
  { operation: "score",          tier: 1, provider: "ollama", model: "llama3.2:3b",  fallback: "anthropic" },
  { operation: "detect_intent",  tier: 1, provider: "ollama", model: "llama3.2:3b",  fallback: null },

  // ── Tier 2 (Quality Local — Ollama) ────────────────────
  { operation: "draft",          tier: 2, provider: "ollama", model: "llama3.1:8b",  fallback: "anthropic" },
  { operation: "analyze",        tier: 2, provider: "ollama", model: "llama3.1:8b",  fallback: "anthropic" },
  { operation: "plan",           tier: 2, provider: "ollama", model: "llama3.1:8b",  fallback: "anthropic" },
  { operation: "search_augment", tier: 2, provider: "ollama", model: "mistral:7b",   fallback: "anthropic" },
  { operation: "code_review",    tier: 2, provider: "ollama", model: "qwen2.5:14b",  fallback: "anthropic" },
  { operation: "diff_summary",   tier: 2, provider: "ollama", model: "llama3.1:8b",  fallback: "anthropic" },

  // ── Tier 3 (Anthropic — finalization) ──────────────────
  { operation: "finalize",       tier: 3, provider: "anthropic", model: "claude-sonnet-4-20250514", fallback: null },
  { operation: "reason",         tier: 3, provider: "anthropic", model: "claude-sonnet-4-20250514", fallback: null },
  { operation: "generate_code",  tier: 3, provider: "anthropic", model: "claude-sonnet-4-20250514", fallback: null },
  { operation: "generate_page",  tier: 3, provider: "anthropic", model: "claude-sonnet-4-20250514", fallback: null },
  { operation: "review_output",  tier: 3, provider: "anthropic", model: "claude-sonnet-4-20250514", fallback: null },
  { operation: "heavy_analysis", tier: 3, provider: "anthropic", model: "claude-opus-4-20250514",   fallback: null },
  { operation: "write_spec",     tier: 3, provider: "anthropic", model: "claude-opus-4-20250514",   fallback: null },
  { operation: "persona_generate",tier:3, provider: "anthropic", model: "claude-sonnet-4-20250514", fallback: null },
  { operation: "curriculum_plan",tier: 3, provider: "anthropic", model: "claude-sonnet-4-20250514", fallback: null },
];
```

---

## 4. The ModelRouter — Core Pattern

The `ModelRouter` is the single entry point for all AI calls. No module
calls Ollama or Anthropic directly. All calls go through `modelRouter.complete()`.

This follows:
- **Strategy Pattern** — provider is interchangeable behind `AIProvider` interface
- **Chain of Responsibility** — fallback chain is a linked list of providers
- **Decorator Pattern** — `withCache()`, `withRetry()`, `withLogging()` wrap calls
- **Factory Pattern** — `ModelRouter.forOperation()` selects the right config

```typescript
// src/ai/ModelRouter.ts

interface CompletionRequest {
  operation:    OperationType;
  agent_id?:    string;         // e.g. "scribe", "yoriki", "sar-coder"
  prompt:       string;
  system?:      string;
  max_tokens?:  number;
  temperature?: number;
  stream?:      boolean;
  json_mode?:   boolean;        // force JSON output
}

interface CompletionResponse {
  text:          string;
  provider_used: string;        // "ollama" | "lmstudio" | "anthropic"
  model_used:    string;
  tokens_in:     number;
  tokens_out:    number;
  latency_ms:    number;
  tier_used:     1 | 2 | 3;
  escalated:     boolean;       // true if fallback was triggered
  cost_usd:      number;        // 0 for local, calculated for Anthropic
}

class ModelRouter {
  constructor(
    private registry:  ProviderRegistry,
    private config:    RoutingConfigRepository,
    private log:       AIUsageLogger,
  ) {}

  async complete(req: CompletionRequest): Promise<CompletionResponse> {
    // 1. Resolve routing config for this operation + agent
    const rule = await this.config.resolve(req.operation, req.agent_id);

    // 2. Build provider chain (primary + fallback)
    const chain = this.buildChain(rule);

    // 3. Try each provider in chain
    for (const { provider, model, isFallback } of chain) {
      const start = Date.now();
      try {
        const result = await provider.complete({
          model,
          prompt:      req.prompt,
          system:      req.system,
          max_tokens:  req.max_tokens ?? 2048,
          temperature: req.temperature ?? 0.7,
          json_mode:   req.json_mode ?? false,
        });

        const response: CompletionResponse = {
          text:          result.text,
          provider_used: provider.id,
          model_used:    model,
          tokens_in:     result.tokens_in,
          tokens_out:    result.tokens_out,
          latency_ms:    Date.now() - start,
          tier_used:     rule.tier as 1 | 2 | 3,
          escalated:     isFallback,
          cost_usd:      provider.estimateCost(result.tokens_in, result.tokens_out, model),
        };

        // Log asynchronously — never block response
        this.log.record(req, response).catch(console.warn);

        return response;

      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`[ModelRouter] ${provider.id}/${model} failed: ${msg}`);

        // If this was the last provider and no fallback, rethrow
        if (!isFallback || provider === chain.at(-1)?.provider) {
          throw new Error(
            `AI completion failed for operation "${req.operation}": ${msg}`
          );
        }
        // Otherwise continue to next in chain
      }
    }

    throw new Error(`All providers exhausted for operation "${req.operation}"`);
  }

  private buildChain(
    rule: RoutingRule
  ): Array<{ provider: AIProvider; model: string; isFallback: boolean }> {
    const chain: Array<{ provider: AIProvider; model: string; isFallback: boolean }> = [];

    // Primary
    const primary = this.registry.get(rule.provider);
    if (primary?.available) {
      chain.push({ provider: primary, model: rule.model, isFallback: false });
    }

    // Fallback (if configured and different from primary)
    if (rule.fallback && rule.fallback !== rule.provider) {
      const fallback = this.registry.get(rule.fallback);
      if (fallback?.available) {
        // Use the default model for the fallback provider
        const fallbackModel = this.config.getDefaultModelFor(rule.fallback, rule.operation);
        chain.push({ provider: fallback, model: fallbackModel, isFallback: true });
      }
    }

    if (chain.length === 0) {
      throw new Error(
        `No available provider for operation "${rule.operation}". ` +
        `Required: ${rule.provider}, fallback: ${rule.fallback ?? "none"}`
      );
    }

    return chain;
  }
}
```

### Usage at Call Sites

```typescript
// Anywhere in the codebase — always through the router
import { modelRouter } from "../ai/router";  // singleton

// SAR Coder — draft code
const draft = await modelRouter.complete({
  operation: "draft",
  agent_id:  "sar-coder",
  system:    "You are an expert TypeScript developer...",
  prompt:    `Implement this feature: ${spec}`,
  max_tokens: 4096,
});

// SAR Coder — finalize the draft (escalates to Anthropic)
const final = await modelRouter.complete({
  operation: "finalize",
  agent_id:  "sar-coder",
  system:    "Review and finalize this TypeScript implementation...",
  prompt:    `Draft:\n${draft.text}\n\nSpec:\n${spec}`,
  max_tokens: 4096,
});

// Scribe — write spec document (Anthropic — Opus 4)
const spec = await modelRouter.complete({
  operation: "write_spec",
  agent_id:  "scribe",
  prompt:    `Based on this design discussion:\n${discussion}`,
  max_tokens: 8000,
});

// Yoriki — route a task (fast, local Ollama)
const routing = await modelRouter.complete({
  operation: "route",
  agent_id:  "yoriki",
  json_mode: true,
  prompt:    `Which agent should handle: "${task.title}"? Respond with JSON: { agent: string }`,
  max_tokens: 100,
});

// Ital SAR — classify a scraped source
const classification = await modelRouter.complete({
  operation:   "classify",
  agent_id:    "ital-sar",
  json_mode:   true,
  prompt:      `Classify this source: ${sourceUrl}. JSON: { category: string, trust_score: number }`,
  max_tokens:  200,
  temperature: 0.1,
});
```

---

## 5. Fallback Chain

The fallback behavior per operation type is configurable. Three modes:

```typescript
type FallbackMode =
  | "escalate"    // auto-escalate to next tier (Anthropic) — transparent to caller
  | "fail"        // throw immediately — caller handles the error
  | "silent"      // return empty/null — operation is optional
```

### Default Fallback Modes by Operation Type

```typescript
// Classification and routing: fail loud (we need correct routing)
{ operation: "route",    fallback_mode: "fail" }
{ operation: "classify", fallback_mode: "escalate" }

// Draft and analysis: escalate silently (user doesn't need to know)
{ operation: "draft",    fallback_mode: "escalate" }
{ operation: "analyze",  fallback_mode: "escalate" }

// Finalization: fail loud (if Anthropic is down, don't ship garbage)
{ operation: "finalize",      fallback_mode: "fail" }
{ operation: "generate_code", fallback_mode: "fail" }
{ operation: "generate_page", fallback_mode: "fail" }

// Heavy ops: fail loud with clear error surfaced to admin task queue
{ operation: "write_spec",     fallback_mode: "fail" }
{ operation: "heavy_analysis", fallback_mode: "fail" }
```

When a fallback triggers on `escalate` mode:
1. Log the escalation event to `ai_usage_log` with `escalated: true`
2. Post to `#ops` chat: `[AI] Escalated ${operation} from ${primary} to Anthropic`
3. Create an `admin_task` if escalation rate exceeds threshold (configurable)

---

## 6. Provider Interface — SOLID Compliance

All providers implement `AIProvider`. Adding a new provider (Groq, Mistral Cloud, etc.)
is one new class — zero changes to existing code. **OCP enforced.**

```typescript
// src/ai/providers/AIProvider.ts

interface AICompletionOptions {
  model:       string;
  prompt:      string;
  system?:     string;
  max_tokens:  number;
  temperature: number;
  json_mode:   boolean;
  stream?:     boolean;
}

interface AICompletionResult {
  text:       string;
  tokens_in:  number;
  tokens_out: number;
}

interface AIProvider {
  readonly id:        string;    // "ollama" | "lmstudio" | "anthropic"
  readonly available: boolean;
  readonly models:    DetectedModel[];

  complete(opts: AICompletionOptions): Promise<AICompletionResult>;
  estimateCost(tokensIn: number, tokensOut: number, model: string): number;
  testConnection(): Promise<boolean>;
}
```

### Ollama Provider Implementation

```typescript
// src/ai/providers/OllamaProvider.ts

class OllamaProvider implements AIProvider {
  readonly id = "ollama";
  available = false;
  models: DetectedModel[] = [];

  constructor(
    private baseUrl: string = "http://localhost:11434"
  ) {}

  async complete(opts: AICompletionOptions): Promise<AICompletionResult> {
    const messages: OllamaChatMessage[] = [];
    if (opts.system) messages.push({ role: "system", content: opts.system });
    messages.push({ role: "user", content: opts.prompt });

    const body: OllamaChatRequest = {
      model:    opts.model,
      messages,
      stream:   false,
      options: {
        temperature: opts.temperature,
        num_predict: opts.max_tokens,
      },
      ...(opts.json_mode ? { format: "json" } : {}),
    };

    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(body),
      signal:  AbortSignal.timeout(120_000),  // 2min timeout
    });

    if (!res.ok) throw new Error(`Ollama API error: ${res.status}`);

    const data = await res.json() as OllamaChatResponse;

    return {
      text:       data.message.content,
      tokens_in:  data.prompt_eval_count  ?? 0,
      tokens_out: data.eval_count         ?? 0,
    };
  }

  estimateCost(): number {
    return 0;  // local model — always free
  }

  async testConnection(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`,
        { signal: AbortSignal.timeout(3000) });
      return res.ok;
    } catch {
      return false;
    }
  }
}
```

### LM Studio Provider Implementation

```typescript
// src/ai/providers/LMStudioProvider.ts
// LM Studio uses OpenAI-compatible API — nearly identical to OpenAI client

class LMStudioProvider implements AIProvider {
  readonly id = "lmstudio";
  available = false;
  models: DetectedModel[] = [];

  constructor(
    private baseUrl: string = "http://localhost:1234"
  ) {}

  async complete(opts: AICompletionOptions): Promise<AICompletionResult> {
    const messages: ChatMessage[] = [];
    if (opts.system) messages.push({ role: "system", content: opts.system });
    messages.push({ role: "user", content: opts.prompt });

    const body = {
      model:       opts.model,
      messages,
      max_tokens:  opts.max_tokens,
      temperature: opts.temperature,
      stream:      false,
      ...(opts.json_mode ? { response_format: { type: "json_object" } } : {}),
    };

    const res = await fetch(`${this.baseUrl}/v1/chat/completions`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(body),
      signal:  AbortSignal.timeout(120_000),
    });

    if (!res.ok) throw new Error(`LM Studio API error: ${res.status}`);

    const data = await res.json() as OpenAIChatResponse;
    const choice = data.choices[0];

    return {
      text:       choice.message.content ?? "",
      tokens_in:  data.usage?.prompt_tokens     ?? 0,
      tokens_out: data.usage?.completion_tokens ?? 0,
    };
  }

  estimateCost(): number {
    return 0;  // local model
  }

  async testConnection(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/v1/models`,
        { signal: AbortSignal.timeout(3000) });
      return res.ok;
    } catch {
      return false;
    }
  }
}
```

### Anthropic Provider Implementation

```typescript
// src/ai/providers/AnthropicProvider.ts

// Pricing per 1M tokens (input/output) — update when Anthropic changes rates
const ANTHROPIC_PRICING: Record<string, { in: number; out: number }> = {
  "claude-haiku-4-5-20251001":  { in: 0.80,  out: 4.00  },
  "claude-sonnet-4-20250514":   { in: 3.00,  out: 15.00 },
  "claude-opus-4-20250514":     { in: 15.00, out: 75.00 },
};

class AnthropicProvider implements AIProvider {
  readonly id = "anthropic";
  available = false;
  models: DetectedModel[] = [];

  constructor(private apiKey: string) {
    this.available = Boolean(apiKey);
  }

  async complete(opts: AICompletionOptions): Promise<AICompletionResult> {
    const body: AnthropicRequest = {
      model:      opts.model,
      max_tokens: opts.max_tokens,
      system:     opts.system,
      messages:   [{ role: "user", content: opts.prompt }],
      ...(opts.json_mode ? {
        // Claude doesn't have native JSON mode — inject it in system prompt
        system: `${opts.system ?? ""}\n\nRespond ONLY with valid JSON. No explanation, no markdown.`.trim(),
      } : {}),
    };

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method:  "POST",
      headers: {
        "Content-Type":      "application/json",
        "x-api-key":         this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body:   JSON.stringify(body),
      signal: AbortSignal.timeout(120_000),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({})) as { error?: { message: string } };
      throw new Error(`Anthropic API error ${res.status}: ${err.error?.message ?? res.statusText}`);
    }

    const data = await res.json() as AnthropicResponse;
    const text = data.content
      .filter(b => b.type === "text")
      .map(b => b.text)
      .join("");

    return {
      text,
      tokens_in:  data.usage.input_tokens,
      tokens_out: data.usage.output_tokens,
    };
  }

  estimateCost(tokensIn: number, tokensOut: number, model: string): number {
    const pricing = ANTHROPIC_PRICING[model];
    if (!pricing) return 0;
    return (tokensIn / 1_000_000) * pricing.in
         + (tokensOut / 1_000_000) * pricing.out;
  }

  async testConnection(): Promise<boolean> {
    return Boolean(this.apiKey);
  }
}
```

---

## 7. Database Schema Additions

Add these tables to `src/db/schema.ts`.

```typescript
// ── AI Provider Configuration ─────────────────────────────

// Live provider status (in-memory + persisted for history)
export const aiProviders = sqliteTable("ai_providers", {
  id:           text("id").primaryKey(),  // "ollama" | "lmstudio" | "anthropic"
  available:    bool("available"),
  url:          text("url").notNull(),
  latency_ms:   integer("latency_ms"),
  model_count:  integer("model_count").notNull().default(0),
  last_checked: ts("last_checked"),
  error:        text("error"),
});

// Models available across all providers
export const aiModels = sqliteTable("ai_models", {
  id:          text("id").primaryKey(),  // "ollama/llama3.2:3b"
  provider_id: text("provider_id").notNull().references(() => aiProviders.id),
  model_id:    text("model_id").notNull(),  // "llama3.2:3b"
  name:        text("name").notNull(),
  family:      text("family"),
  size_gb:     real("size_gb"),
  context:     integer("context"),
  detected_at: ts("detected_at"),
});

// Routing configuration (overrides DEFAULT_ROUTING table)
export const aiRoutingConfig = sqliteTable("ai_routing_config", {
  id:            text("id").primaryKey(),
  operation:     text("operation").notNull(),  // OperationType
  agent_id:      text("agent_id"),             // null = applies to all agents
  tier:          integer("tier").notNull(),
  provider_id:   text("provider_id").notNull(),
  model_id:      text("model_id").notNull(),
  fallback_id:   text("fallback_id"),          // null = no fallback
  fallback_mode: text("fallback_mode", {
                   enum: ["escalate", "fail", "silent"]
                 }).notNull().default("escalate"),
  enabled:       bool("enabled").default(true),
  updated_at:    ts("updated_at"),
  updated_by:    text("updated_by"),           // user id
});

// AI usage log (every completion call)
export const aiUsageLog = sqliteTable("ai_usage_log", {
  id:            text("id").primaryKey(),
  operation:     text("operation").notNull(),
  agent_id:      text("agent_id"),
  provider_used: text("provider_used").notNull(),
  model_used:    text("model_used").notNull(),
  tier_used:     integer("tier_used").notNull(),
  escalated:     bool("escalated").default(false),
  tokens_in:     integer("tokens_in").notNull(),
  tokens_out:    integer("tokens_out").notNull(),
  latency_ms:    integer("latency_ms").notNull(),
  cost_usd:      real("cost_usd").notNull().default(0),
  success:       bool("success").notNull().default(true),
  error:         text("error"),
  ts:            integer("ts", { mode: "timestamp" })
                   .notNull()
                   .default(sql`(strftime('%s','now'))`),
});
// Index heavily: ts, provider_used, operation, agent_id
```

---

## 8. Admin Panel — Provider Management UI

New section in the admin sidebar under **MANAGE**:

```
MANAGE
  Apps
  Page Gen
  Analytics
  AI Providers  ← NEW
```

### Provider Status Panel

```
┌─────────────────────────────────────────────────────────────┐
│  AI PROVIDERS                            [Test All] [Refresh]│
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ● Ollama           ✓ Running · 8 models · 42ms            │
│    localhost:11434                                          │
│    llama3.2:3b  llama3.1:8b  qwen2.5:14b  mistral:7b ...  │
│    [Configure]  [Pull Model ▾]                              │
│                                                             │
│  ● LM Studio        ○ Not detected                         │
│    localhost:1234                                           │
│    Start LM Studio to enable local model fallback.         │
│    [Configure URL]                                          │
│                                                             │
│  ● Anthropic        ✓ API key set · Claude Sonnet 4        │
│    api.anthropic.com                                        │
│    claude-haiku-4-5  claude-sonnet-4  claude-opus-4        │
│    [Configure]                                              │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### Routing Configuration Panel

```
┌─────────────────────────────────────────────────────────────┐
│  ROUTING CONFIGURATION             [Reset Defaults] [Save]  │
│                                                             │
│  Filter: [All agents ▾]  [All operations ▾]                │
├──────────────────┬────────┬────────────────┬───────────────┤
│  Operation       │  Tier  │  Provider/Model │  Fallback     │
├──────────────────┼────────┼────────────────┼───────────────┤
│  classify        │  1     │  ollama /      │  anthropic /  │
│                  │        │  [llama3.2:3b▾]│  [sonnet-4 ▾] │
│  extract         │  1     │  ollama /      │  anthropic /  │
│                  │        │  [llama3.2:3b▾]│  [sonnet-4 ▾] │
│  draft           │  2     │  ollama /      │  anthropic /  │
│                  │        │  [llama3.1:8b▾]│  [sonnet-4 ▾] │
│  generate_code   │  3     │  anthropic /   │  none         │
│                  │        │  [sonnet-4  ▾] │               │
│  generate_page   │  3     │  anthropic /   │  none         │
│                  │        │  [sonnet-4  ▾] │               │
│  write_spec      │  3     │  anthropic /   │  none         │
│                  │        │  [opus-4    ▾] │               │
└──────────────────┴────────┴────────────────┴───────────────┘
```

All dropdowns show only **detected + available** models. Selecting a model from
an unavailable provider shows a warning: `⚠ Ollama not running — this will fail`.

### Per-Agent Override Panel

```
┌─────────────────────────────────────────────────────────────┐
│  AGENT OVERRIDES                                            │
│                                                             │
│  Agent: [Scribe ▾]                                         │
│                                                             │
│  ◉ Use global routing rules (default)                      │
│  ○ Custom overrides for this agent:                        │
│                                                             │
│  ┌────────────────────┬──────────────────────────────────┐ │
│  │  write_spec        │  anthropic / claude-opus-4   ▾   │ │
│  │  draft             │  anthropic / claude-sonnet-4 ▾   │ │
│  │  finalize          │  anthropic / claude-opus-4   ▾   │ │
│  └────────────────────┴──────────────────────────────────┘ │
│                                                   [+ Add]   │
└─────────────────────────────────────────────────────────────┘
```

---

## 9. Observability — Cost, Latency, Escalations

### New API Endpoints

```
GET  /api/ai/providers              → current provider status (live)
GET  /api/ai/providers/:id/models   → models for a provider
POST /api/ai/providers/:id/test     → trigger connection test (admin)

GET  /api/ai/routing                → full routing config table
PUT  /api/ai/routing/:id            → update a routing rule (admin)
POST /api/ai/routing/reset          → reset to defaults (owner)

GET  /api/ai/usage?days=7           → usage summary
GET  /api/ai/usage/cost?days=30     → cost breakdown by provider/model
GET  /api/ai/usage/latency          → p50/p95 latency per provider
GET  /api/ai/usage/escalations      → escalation events and rates
```

### Analytics Queries

```typescript
// Cost per day by provider
SELECT
  date(ts, 'unixepoch') as day,
  provider_used,
  SUM(cost_usd)          as total_cost,
  SUM(tokens_in)         as total_tokens_in,
  SUM(tokens_out)        as total_tokens_out,
  COUNT(*)               as call_count
FROM ai_usage_log
WHERE ts >= strftime('%s', 'now', '-30 days')
GROUP BY day, provider_used
ORDER BY day DESC;

-- p50/p95 latency per provider
SELECT
  provider_used,
  model_used,
  COUNT(*)                           as calls,
  AVG(latency_ms)                    as avg_ms,
  -- Bun/SQLite doesn't have percentile fns — approximate
  MIN(latency_ms)                    as min_ms,
  MAX(latency_ms)                    as max_ms
FROM ai_usage_log
WHERE success = 1
  AND ts >= strftime('%s', 'now', '-7 days')
GROUP BY provider_used, model_used;

-- Escalation rate
SELECT
  operation,
  COUNT(*)                                 as total,
  SUM(CASE WHEN escalated = 1 THEN 1 END) as escalations,
  ROUND(
    100.0 * SUM(CASE WHEN escalated = 1 THEN 1 END) / COUNT(*),
    1
  )                                        as escalation_pct
FROM ai_usage_log
WHERE ts >= strftime('%s', 'now', '-7 days')
GROUP BY operation
HAVING escalations > 0
ORDER BY escalation_pct DESC;
```

### Analytics Dashboard Panel

New card in the admin dashboard:

```
┌──────────────────────────────────────────────────────┐
│  AI USAGE — Last 7 Days                              │
│                                                      │
│  Calls      Cost        Escalations  Avg Latency     │
│  1,247      $0.83       12 (1.0%)    847ms           │
│                                                      │
│  By Provider:                                        │
│  Ollama     ████████████████░░░░  84%  $0.00         │
│  Anthropic  ████░░░░░░░░░░░░░░░░  16%  $0.83         │
│                                                      │
│  Top Escalation Reasons:                             │
│  ollama/llama3.1:8b timeout    8 times               │
│  ollama not reachable          4 times               │
└──────────────────────────────────────────────────────┘
```

---

## 10. Per-Agent Configuration

Each Ronin agent and RastaCamp service has a declared operation profile.
This drives the default routing config shown in the admin panel.

```typescript
// src/ai/agentProfiles.ts

export const AGENT_PROFILES: Record<string, AgentProfile> = {
  // ── Ronin agents ──────────────────────────────────────
  "scribe": {
    name:        "Scribe",
    description: "Formalizes design discussions into spec documents",
    primary_operations: ["write_spec", "draft", "finalize"],
    default_tier: 3,   // Scribe always needs quality — Anthropic preferred
  },
  "yoriki": {
    name:        "Yoriki",
    description: "Task coordinator — routes work to agents",
    primary_operations: ["route", "classify", "detect_intent"],
    default_tier: 1,   // Fast decisions — local Ollama
  },
  "ontologist": {
    name:        "Ontologist",
    description: "Extracts and stores knowledge from interactions",
    primary_operations: ["extract", "analyze", "summarize_short"],
    default_tier: 2,   // Quality needed for knowledge accuracy
  },
  "messenger": {
    name:        "Messenger",
    description: "Composes human-facing messages and notifications",
    primary_operations: ["draft", "summarize_short"],
    default_tier: 2,
  },

  // ── App agents ────────────────────────────────────────
  "sar-coder": {
    name:        "SAR Coder",
    description: "Autonomous code generation agent",
    primary_operations: ["analyze", "draft", "generate_code", "finalize", "code_review"],
    default_tier: 3,   // Code generation quality gate = Anthropic
  },
  "ital-sar": {
    name:        "Ital SAR Daemon",
    description: "Source discovery and article drafting for Ital",
    primary_operations: ["classify", "score", "draft", "extract"],
    default_tier: 1,   // High volume scraping — keep local
  },
  "mngr-planner": {
    name:        "MNGR Planner",
    description: "Breaks POLIS resolutions into project tasks",
    primary_operations: ["plan", "analyze", "draft"],
    default_tier: 2,
  },
  "persona-api-gen": {
    name:        "PersonaAPI Generator",
    description: "Character generation for PersonaAPI service",
    primary_operations: ["persona_generate"],
    default_tier: 3,   // User-facing quality product
  },
  "dojo-tutor": {
    name:        "Dojo Tutor",
    description: "Adaptive curriculum and tutoring for Dojo Learn",
    primary_operations: ["curriculum_plan", "draft", "analyze"],
    default_tier: 3,   // Educational quality matters
  },
};
```

---

## 11. Operation Type Registry

Full table of all operations with their default tier, suggested models, and which
studio services use them.

| Operation | Tier | Default Model | Used By |
|-----------|------|---------------|---------|
| `classify` | 1 | ollama/llama3.2:3b | ital-sar, yoriki |
| `extract` | 1 | ollama/llama3.2:3b | ontologist, ital-sar |
| `summarize_short` | 1 | ollama/llama3.2:3b | messenger, ontologist |
| `route` | 1 | ollama/llama3.2:3b | yoriki |
| `score` | 1 | ollama/llama3.2:3b | ital-sar |
| `detect_intent` | 1 | ollama/llama3.2:3b | yoriki |
| `draft` | 2 | ollama/llama3.1:8b | scribe, messenger, itar-sar, mngr-planner |
| `analyze` | 2 | ollama/llama3.1:8b | ontologist, sar-coder, mngr-planner |
| `plan` | 2 | ollama/llama3.1:8b | mngr-planner |
| `search_augment` | 2 | ollama/mistral:7b | ital-sar, scribe |
| `code_review` | 2 | ollama/qwen2.5:14b | sar-coder |
| `diff_summary` | 2 | ollama/llama3.1:8b | sar-coder |
| `finalize` | 3 | anthropic/claude-sonnet-4 | sar-coder, scribe |
| `reason` | 3 | anthropic/claude-sonnet-4 | sar-coder, scribe |
| `generate_code` | 3 | anthropic/claude-sonnet-4 | sar-coder |
| `generate_page` | 3 | anthropic/claude-sonnet-4 | studio-admin page gen |
| `review_output` | 3 | anthropic/claude-sonnet-4 | sar-coder |
| `heavy_analysis` | 3 | anthropic/claude-opus-4 | scribe, sar-coder |
| `write_spec` | 3 | anthropic/claude-opus-4 | scribe |
| `persona_generate` | 3 | anthropic/claude-sonnet-4 | persona-api |
| `curriculum_plan` | 3 | anthropic/claude-sonnet-4 | dojo-tutor |

---

## 12. File Structure Additions

```
studio-admin/src/
  ai/                              ← NEW — entire AI subsystem
    ModelRouter.ts                 ← Core router (Strategy + Chain of Resp.)
    ProviderRegistry.ts            ← Live provider state (Singleton)
    ProviderDetector.ts            ← Auto-detection (Ollama, LM Studio, Anthropic)
    AIUsageLogger.ts               ← Async usage logger (never blocks)
    agentProfiles.ts               ← Agent → operation type declarations
    defaults.ts                    ← DEFAULT_ROUTING seed data
    providers/
      AIProvider.ts                ← Interface (ISP — narrow)
      OllamaProvider.ts            ← Ollama REST API client
      LMStudioProvider.ts          ← OpenAI-compatible client
      AnthropicProvider.ts         ← Anthropic API client
    routes/
      providers.ts                 ← GET /api/ai/providers, POST /test
      routing.ts                   ← GET/PUT /api/ai/routing
      usage.ts                     ← GET /api/ai/usage/*

  repositories/
    AIRoutingRepository.ts         ← NEW — CRUD for ai_routing_config
    AIUsageRepository.ts           ← NEW — query ai_usage_log
```

---

## 13. Implementation Checklist

### Schema & Seed

- [ ] Add `ai_providers`, `ai_models`, `ai_routing_config`, `ai_usage_log` tables to `schema.ts`
- [ ] Add migration for new tables
- [ ] Seed `ai_routing_config` from `DEFAULT_ROUTING` in `seed.ts`
- [ ] Seed `ai_providers` with `{ id, url }` stubs (status filled by detector)

### Core AI System

- [ ] `AIProvider.ts` interface
- [ ] `OllamaProvider.ts` — REST client with `AbortSignal.timeout(120_000)`
- [ ] `LMStudioProvider.ts` — OpenAI-compatible client
- [ ] `AnthropicProvider.ts` — Anthropic API client with pricing table
- [ ] `ProviderDetector.ts` — `detectAll()`, Bun.cron re-detection every 60s
- [ ] `ProviderRegistry.ts` — in-memory singleton, updated by detector
- [ ] `AIRoutingRepository.ts` — resolve routing rule for (operation, agent_id)
- [ ] `ModelRouter.ts` — `complete()`, `buildChain()`, fallback logic
- [ ] `AIUsageLogger.ts` — fire-and-forget async logger to `ai_usage_log`
- [ ] Wire `ModelRouter` singleton in `server.ts` composition root
- [ ] Export `modelRouter` for use across all services

### Routes

- [ ] `GET /api/ai/providers` — current status from registry
- [ ] `POST /api/ai/providers/:id/test` — trigger `testConnection()`
- [ ] `GET /api/ai/routing` — full config table with available models joined
- [ ] `PUT /api/ai/routing/:id` — update rule, validate model exists
- [ ] `POST /api/ai/routing/reset` — restore defaults (owner only)
- [ ] `GET /api/ai/usage?days=N` — aggregated usage summary
- [ ] `GET /api/ai/usage/cost` — cost by provider
- [ ] `GET /api/ai/usage/latency` — avg/min/max latency
- [ ] `GET /api/ai/usage/escalations` — escalation rate by operation

### Migration of Existing Callers

- [ ] `src/modules/pages/generator.ts` → replace direct `fetch` to Anthropic with `modelRouter.complete({ operation: "generate_page", ... })`
- [ ] Any future SAR daemon callers → always go through `modelRouter`
- [ ] PersonaAPI → `modelRouter.complete({ operation: "persona_generate", agent_id: "persona-api-gen", ... })`
- [ ] Dojo → `modelRouter.complete({ operation: "curriculum_plan", agent_id: "dojo-tutor", ... })`

### Admin UI (Phase 2 addition)

- [ ] Provider status panel with live detection state
- [ ] Routing config table (editable dropdowns, only available models shown)
- [ ] Per-agent override panel
- [ ] AI usage card on dashboard (calls, cost, escalation rate)
- [ ] Detailed analytics view under AI Providers section

### Startup Integration

- [ ] `server.ts`: run `detector.detectAll()` before serving, post summary to #ops
- [ ] `server.ts`: `Bun.cron("* * * * *", ...)` for 60s re-detection
- [ ] `server.ts`: wire EventBus event `"provider:status_changed"` when availability changes
- [ ] Post to `#ops` chat when a provider goes from available → unavailable or back

---

## Design Pattern Compliance Summary

| Pattern | Applied Where |
|---------|--------------|
| Strategy | `AIProvider` interface — Ollama, LM Studio, Anthropic are interchangeable |
| Chain of Responsibility | Fallback chain in `ModelRouter.buildChain()` |
| Factory | `TaskFactory.escalationAlert()` when escalation rate exceeds threshold |
| Observer | `bus.emit("provider:status_changed", ...)` drives #ops chat posts + dashboard refresh |
| Repository | `AIRoutingRepository`, `AIUsageRepository` abstract all DB access |
| Singleton | `ProviderRegistry`, `ModelRouter` — one instance, injected everywhere |
| Decorator | `withLogging()`, `withRetry()` wrap provider calls transparently |
| State Machine | Provider status transitions: `unknown → available → unavailable → available` |

---

*This amendment is an addendum to `SPEC.md` and must be read alongside it.*  
*All patterns and principles in SPEC.md §4 and §5 apply here without exception.*  
*The `ModelRouter` is the single entry point for all AI calls across the entire studio.*
