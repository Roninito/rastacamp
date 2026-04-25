import { OllamaProvider }    from "./providers/OllamaProvider.ts";
import { LMStudioProvider }  from "./providers/LMStudioProvider.ts";
import { AnthropicProvider } from "./providers/AnthropicProvider.ts";
import type { ProviderStatus } from "./providers/AIProvider.ts";

export class ProviderDetector {
  readonly #ollama:    OllamaProvider;
  readonly #lmstudio: LMStudioProvider;
  readonly #anthropic: AnthropicProvider;

  constructor() {
    this.#ollama    = new OllamaProvider(process.env.OLLAMA_URL    ?? "http://localhost:11434");
    this.#lmstudio  = new LMStudioProvider(process.env.LMSTUDIO_URL ?? "http://localhost:1234");
    this.#anthropic = new AnthropicProvider(process.env.ANTHROPIC_API_KEY ?? "");
  }

  async detectOllama(): Promise<ProviderStatus> {
    const result = await this.#ollama.testConnection();
    return { id: "ollama", url: this.#ollama.url, last_checked: new Date(), ...result };
  }

  async detectLMStudio(): Promise<ProviderStatus> {
    const result = await this.#lmstudio.testConnection();
    return { id: "lmstudio", url: this.#lmstudio.url, last_checked: new Date(), ...result };
  }

  async detectAnthropic(): Promise<ProviderStatus> {
    const result = await this.#anthropic.testConnection();
    return { id: "anthropic", url: this.#anthropic.url, last_checked: new Date(), ...result };
  }

  async detectAll(): Promise<ProviderStatus[]> {
    const [ollama, lmstudio, anthropic] = await Promise.all([
      this.detectOllama(),
      this.detectLMStudio(),
      this.detectAnthropic(),
    ]);
    return [ollama, lmstudio, anthropic];
  }

  getOllamaProvider()    { return this.#ollama; }
  getLMStudioProvider()  { return this.#lmstudio; }
  getAnthropicProvider() { return this.#anthropic; }
}
