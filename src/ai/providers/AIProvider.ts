export interface DetectedModel {
  id:          string;
  name:        string;
  size_gb:     number;
  family:      string;
  context_len: number;
  tier:        1 | 2 | 3;
}

export interface ProviderStatus {
  id:           string;
  available:    boolean;
  url:          string;
  models:       DetectedModel[];
  latency_ms:   number | null;
  last_checked: Date;
  error?:       string;
}

export interface CompletionRequest {
  operation: string;
  agent_id?:  string;
  prompt:     string;
  system?:    string;
  max_tokens?: number;
}

export interface CompletionResult {
  text:          string;
  provider_used: string;
  model_used:    string;
  tokens_in:     number;
  tokens_out:    number;
  latency_ms:    number;
  escalated:     boolean;
}

export interface AIProvider {
  id:           string;
  url:          string;
  testConnection(): Promise<Pick<ProviderStatus, "available" | "latency_ms" | "models" | "error">>;
  complete(model: string, req: CompletionRequest): Promise<CompletionResult>;
}
