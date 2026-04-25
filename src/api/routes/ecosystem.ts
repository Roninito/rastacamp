// Ecosystem service health polling — pings sibling Bun apps

export interface ServiceHealth {
  id:      string;
  name:    string;
  port:    number;
  url:     string;
  online:  boolean;
  latency: number | null;
  error:   string | null;
}

const SERVICES: Omit<ServiceHealth, "online" | "latency" | "error">[] = [
  { id: "ronin",  name: "Ronin",  port: 3000, url: "http://localhost:3000/health" },
  { id: "mngr",   name: "MNGR",   port: 4242, url: "http://localhost:4242/health" },
];

async function pingService(
  svc: Omit<ServiceHealth, "online" | "latency" | "error">
): Promise<ServiceHealth> {
  const start = Date.now();
  try {
    const res = await fetch(svc.url, {
      signal: AbortSignal.timeout(3000),
    });
    const latency = Date.now() - start;
    return { ...svc, online: res.ok, latency, error: null };
  } catch (err) {
    return {
      ...svc,
      online:  false,
      latency: null,
      error:   err instanceof Error ? err.message : "unreachable",
    };
  }
}

export async function handleEcosystemStatus(): Promise<Response> {
  const results = await Promise.all(SERVICES.map(pingService));
  return new Response(JSON.stringify(results), {
    headers: { "Content-Type": "application/json" },
  });
}
