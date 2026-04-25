import type { AIProvider, CompletionRequest, CompletionResult, DetectedModel } from "./AIProvider.ts";

// Anthropic pricing per 1k tokens (as of claude-sonnet-4)
const PRICING: Record<string, { in: number; out: number }> = {
  "claude-haiku-4-5-20251001": { in: 0.00025, out: 0.00125 },
  "claude-sonnet-4-20250514":  { in: 0.003,   out: 0.015   },
  "claude-opus-4-20250514":    { in: 0.015,   out: 0.075   },
};

interface AnthropicResponse {
  content: Array<{ type: string; text: string }>;
  usage?:  { input_tokens: number; output_tokens: number };
}

export class AnthropicProvider implements AIProvider {
  readonly id  = "anthropic";
  readonly url = "https://api.anthropic.com";
  readonly #apiKey: string;

  constructor(apiKey: string) {
    this.#apiKey = apiKey;
  }

  async testConnection() {
    if (!this.#apiKey) {
      return { available: false, latency_ms: null, models: [], error: "ANTHROPIC_API_KEY not set" };
    }
    const models: DetectedModel[] = [
      { id: "claude-haiku-4-5-20251001", name: "Claude Haiku 4.5",  size_gb: 0, family: "claude", context_len: 200000, tier: 3 },
      { id: "claude-sonnet-4-20250514",  name: "Claude Sonnet 4",   size_gb: 0, family: "claude", context_len: 200000, tier: 3 },
      { id: "claude-opus-4-20250514",    name: "Claude Opus 4",     size_gb: 0, family: "claude", context_len: 200000, tier: 3 },
    ];
    return { available: true, latency_ms: null, models };
  }

  async complete(model: string, req: CompletionRequest): Promise<CompletionResult> {
    if (!this.#apiKey) throw new Error("ANTHROPIC_API_KEY not set");
    const start = Date.now();
    const res = await fetch(`${this.url}/v1/messages`, {
      method: "POST",
      headers: {
        "Content-Type":      "application/json",
        "x-api-key":         this.#apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: req.max_tokens ?? 4096,
        system:     req.system,
        messages:   [{ role: "user", content: req.prompt }],
      }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
    const data = await res.json() as AnthropicResponse;
    const text = data.content.find((c) => c.type === "text")?.text ?? "";
    const tokIn  = data.usage?.input_tokens  ?? 0;
    const tokOut = data.usage?.output_tokens ?? 0;
    const price  = PRICING[model] ?? { in: 0.003, out: 0.015 };
    const cost   = (tokIn / 1000) * price.in + (tokOut / 1000) * price.out;
    return {
      text,
      provider_used: "anthropic",
      model_used:    model,
      tokens_in:     tokIn,
      tokens_out:    tokOut,
      latency_ms:    Date.now() - start,
      escalated:     false,
      // cost attached separately via usage logger
    };
  }
}
