import { providerRegistry } from "../../ai/ProviderRegistry.ts";
import { ProviderDetector }  from "../../ai/ProviderDetector.ts";

const detector = new ProviderDetector();

export async function handleAIProviders(req: Request, urlPath: string): Promise<Response> {
  // GET /api/ai/providers
  if (req.method === "GET" && urlPath === "/api/ai/providers") {
    return json(providerRegistry.getAll());
  }

  // POST /api/ai/providers/:id/test
  const testMatch = urlPath.match(/^\/api\/ai\/providers\/([^/]+)\/test$/);
  if (req.method === "POST" && testMatch) {
    const id = testMatch[1]!;
    let status;
    if (id === "ollama")    status = await detector.detectOllama();
    else if (id === "lmstudio")  status = await detector.detectLMStudio();
    else if (id === "anthropic") status = await detector.detectAnthropic();
    else return json({ error: "Unknown provider" }, 404);
    providerRegistry.update([status]);
    return json(status);
  }

  return json({ error: "Not found" }, 404);
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
