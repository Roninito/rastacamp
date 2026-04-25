import { providerRegistry } from "./ProviderRegistry.ts";
import { ProviderDetector }  from "./ProviderDetector.ts";
import { aiUsageLogger }     from "./AIUsageLogger.ts";
import type { AIProvider, CompletionRequest, CompletionResult } from "./providers/AIProvider.ts";

// Default routing tiers per operation type
const TIER_MAP: Record<string, 1 | 2 | 3> = {
  // Tier 1 — fast local
  classify:        1, extract:       1, summarize_short: 1,
  route:           1, score:         1, detect_intent:   1,
  // Tier 2 — quality local
  draft:           2, analyze:       2, plan:            2,
  search_augment:  2, code_review:   2, diff_summary:    2,
  // Tier 3 — Anthropic
  finalize:        3, reason:        3, generate_code:   3,
  generate_page:   3, review_output: 3, heavy_analysis:  3,
  write_spec:      3, persona_generate: 3, curriculum_plan: 3,
};

const TIER1_MODELS  = ["llama3.2:3b", "qwen2.5:3b", "phi3.5:mini"];
const TIER2_MODELS  = ["llama3.1:8b", "qwen2.5:14b", "mistral:7b"];
const TIER3_MODEL   = "claude-sonnet-4-20250514";

const detector = new ProviderDetector();

class ModelRouter {
  async complete(req: CompletionRequest): Promise<CompletionResult> {
    const tier = TIER_MAP[req.operation] ?? 2;

    // Build fallback chain based on tier
    const chain = this.#buildChain(tier);

    let lastError: Error | undefined;
    let escalated = false;

    for (const { provider, model, thisTier } of chain) {
      if (thisTier > tier) escalated = true;
      try {
        const result = await provider.complete(model, req);
        aiUsageLogger.log({
          operation:     req.operation,
          agent_id:      req.agent_id,
          provider_used: result.provider_used,
          model_used:    result.model_used,
          tokens_in:     result.tokens_in,
          tokens_out:    result.tokens_out,
          latency_ms:    result.latency_ms,
          escalated,
          success:       true,
        });
        return { ...result, escalated };
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        continue;
      }
    }

    aiUsageLogger.log({
      operation:     req.operation,
      agent_id:      req.agent_id,
      provider_used: "none",
      model_used:    "none",
      success:       false,
      error:         lastError?.message,
    });
    throw lastError ?? new Error("All AI providers failed");
  }

  #buildChain(tier: 1 | 2 | 3) {
    const ollama:    AIProvider = detector.getOllamaProvider();
    const lmstudio:  AIProvider = detector.getLMStudioProvider();
    const anthropic: AIProvider = detector.getAnthropicProvider();
    const chain: Array<{ provider: AIProvider; model: string; thisTier: 1 | 2 | 3 }> = [];

    if (tier <= 1) {
      // Try tier 1 models on Ollama/LMStudio
      const t1Model = this.#pickModel(TIER1_MODELS, "ollama");
      if (t1Model) chain.push({ provider: ollama, model: t1Model, thisTier: 1 });
      else {
        const lmsModel = this.#pickModel(TIER1_MODELS, "lmstudio");
        if (lmsModel) chain.push({ provider: lmstudio, model: lmsModel, thisTier: 1 });
      }
    }

    if (tier <= 2) {
      const t2Model = this.#pickModel(TIER2_MODELS, "ollama");
      if (t2Model) chain.push({ provider: ollama, model: t2Model, thisTier: 2 });
    }

    // Always fall back to Anthropic if available
    if (providerRegistry.isAvailable("anthropic")) {
      chain.push({ provider: anthropic, model: TIER3_MODEL, thisTier: 3 });
    }

    return chain;
  }

  #pickModel(candidates: string[], providerId: string): string | null {
    const status = providerRegistry.get(providerId);
    if (!status?.available) return null;
    const available = status.models.map((m) => m.id);
    return candidates.find((c) => available.includes(c)) ?? (available[0] ?? null);
  }
}

export const modelRouter = new ModelRouter();

// Run provider detection and start cron re-check
export async function initModelRouter(): Promise<void> {
  const statuses = await detector.detectAll();
  providerRegistry.update(statuses);

  const summary = statuses.map((s) =>
    `${s.id}: ${s.available ? `✓ (${s.models.length} models)` : `✗ ${s.error ?? "unavailable"}`}`
  ).join(" | ");
  console.log(`[AI] Providers: ${summary}`);

  // Re-detect every 60 seconds
  setInterval(async () => {
    const updated = await detector.detectAll();
    providerRegistry.update(updated);
  }, 60_000);
}
