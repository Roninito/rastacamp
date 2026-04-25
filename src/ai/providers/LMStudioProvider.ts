import type { AIProvider, CompletionRequest, CompletionResult, DetectedModel } from "./AIProvider.ts";

interface OpenAIModelsResponse {
  data: Array<{ id: string }>;
}

interface OpenAIChatResponse {
  choices: Array<{ message: { content: string } }>;
  usage?: { prompt_tokens: number; completion_tokens: number };
}

function inferFamily(id: string): string {
  const n = id.toLowerCase();
  if (n.includes("llama"))   return "llama";
  if (n.includes("mistral")) return "mistral";
  if (n.includes("phi"))     return "phi";
  if (n.includes("qwen"))    return "qwen";
  if (n.includes("gemma"))   return "gemma";
  return "unknown";
}

export class LMStudioProvider implements AIProvider {
  readonly id  = "lmstudio";
  readonly url: string;

  constructor(url: string) {
    this.url = url;
  }

  async testConnection() {
    const start = Date.now();
    try {
      const res = await fetch(`${this.url}/v1/models`, {
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json() as OpenAIModelsResponse;
      const models: DetectedModel[] = data.data.map((m) => ({
        id:          m.id,
        name:        m.id,
        size_gb:     0,
        family:      inferFamily(m.id),
        context_len: 4096,
        tier:        1 as const,
      }));
      return { available: true, latency_ms: Date.now() - start, models };
    } catch (err) {
      return {
        available: false,
        latency_ms: null,
        models: [],
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async complete(model: string, req: CompletionRequest): Promise<CompletionResult> {
    const start = Date.now();
    const messages = req.system
      ? [{ role: "system", content: req.system }, { role: "user", content: req.prompt }]
      : [{ role: "user", content: req.prompt }];

    const res = await fetch(`${this.url}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages, max_tokens: req.max_tokens }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new Error(`LM Studio ${res.status}: ${await res.text()}`);
    const data = await res.json() as OpenAIChatResponse;
    return {
      text:          data.choices[0]?.message.content ?? "",
      provider_used: "lmstudio",
      model_used:    model,
      tokens_in:     data.usage?.prompt_tokens     ?? 0,
      tokens_out:    data.usage?.completion_tokens ?? 0,
      latency_ms:    Date.now() - start,
      escalated:     false,
    };
  }
}
