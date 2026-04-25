import type { AIProvider, CompletionRequest, CompletionResult, DetectedModel } from "./AIProvider.ts";

interface OllamaTagsResponse {
  models: Array<{
    name:    string;
    size:    number;
    details?: { family?: string; parameter_size?: string };
  }>;
}

interface OllamaGenerateResponse {
  response:           string;
  prompt_eval_count?: number;
  eval_count?:        number;
}

function estimateContext(paramSize?: string): number {
  if (!paramSize) return 8192;
  const n = parseFloat(paramSize);
  if (n >= 70) return 128000;
  if (n >= 13) return 32000;
  return 8192;
}

function inferFamily(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("llama"))    return "llama";
  if (n.includes("mistral") || n.includes("mixtral")) return "mistral";
  if (n.includes("phi"))      return "phi";
  if (n.includes("qwen"))     return "qwen";
  if (n.includes("gemma"))    return "gemma";
  return "unknown";
}

export class OllamaProvider implements AIProvider {
  readonly id  = "ollama";
  readonly url: string;

  constructor(url: string) {
    this.url = url;
  }

  async testConnection() {
    const start = Date.now();
    try {
      const res = await fetch(`${this.url}/api/tags`, {
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json() as OllamaTagsResponse;
      const models: DetectedModel[] = data.models.map((m) => ({
        id:          m.name,
        name:        m.name,
        size_gb:     m.size / 1e9,
        family:      m.details?.family ?? inferFamily(m.name),
        context_len: estimateContext(m.details?.parameter_size),
        tier:        (m.name.includes(":3b") || m.name.includes(":1.7b") || m.name.includes(":3") ? 1 : 2) as 1 | 2,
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
    const prompt = req.system
      ? `System: ${req.system}\n\nUser: ${req.prompt}`
      : req.prompt;

    const res = await fetch(`${this.url}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt, stream: false }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`);
    const data = await res.json() as OllamaGenerateResponse;
    return {
      text:          data.response,
      provider_used: "ollama",
      model_used:    model,
      tokens_in:     data.prompt_eval_count ?? 0,
      tokens_out:    data.eval_count        ?? 0,
      latency_ms:    Date.now() - start,
      escalated:     false,
    };
  }
}
