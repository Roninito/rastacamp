import type { ProviderStatus } from "./providers/AIProvider.ts";

class ProviderRegistry {
  #statuses: Map<string, ProviderStatus> = new Map();

  update(statuses: ProviderStatus[]): void {
    for (const s of statuses) {
      this.#statuses.set(s.id, s);
    }
  }

  get(id: string): ProviderStatus | undefined {
    return this.#statuses.get(id);
  }

  getAll(): ProviderStatus[] {
    return Array.from(this.#statuses.values());
  }

  isAvailable(id: string): boolean {
    return this.#statuses.get(id)?.available ?? false;
  }
}

// Singleton
export const providerRegistry = new ProviderRegistry();
