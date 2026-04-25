import { StudioRepository } from "../../domain/studio/studio.repository.ts";

const repo = new StudioRepository();

export async function handleStudio(req: Request): Promise<Response> {
  if (req.method === "GET") {
    return json(repo.getAll());
  }

  if (req.method === "PUT") {
    const body = await req.json() as Record<string, string>;
    repo.setMany(body);
    return json(repo.getAll());
  }

  return json({ error: "Method not allowed" }, 405);
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
