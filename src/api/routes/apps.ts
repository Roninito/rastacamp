import { AppRepository } from "../../domain/apps/app.repository.ts";
import type { AppInsert, AppUpdate } from "../../domain/apps/app.model.ts";

const repo = new AppRepository();

export async function handleApps(req: Request, urlPath: string): Promise<Response> {
  const method = req.method;

  // GET /api/apps — list all (admin sees hidden too)
  if (method === "GET" && urlPath === "/api/apps") {
    const apps = repo.listAll();
    return json(apps);
  }

  // POST /api/apps — create
  if (method === "POST" && urlPath === "/api/apps") {
    const body = await req.json() as Partial<AppInsert>;
    if (!body.id || !body.slug || !body.name || !body.category) {
      return error(400, "id, slug, name, category are required");
    }
    const app = repo.insert({
      id:          body.id,
      slug:        body.slug,
      name:        body.name,
      tagline:     body.tagline     ?? "",
      description: body.description ?? "",
      category:    body.category,
      status:      body.status      ?? "concept",
      icon:        body.icon        ?? "📦",
      accent:      body.accent      ?? "#F5C518",
      url:         body.url         ?? "",
      github_url:  body.github_url  ?? "",
      pct:         body.pct         ?? 0,
      sort_order:  body.sort_order  ?? 999,
      visible:     body.visible     ?? 1,
    });
    return json(app, 201);
  }

  // PUT /api/apps/:id — update
  const putMatch = urlPath.match(/^\/api\/apps\/([^/]+)$/);
  if (method === "PUT" && putMatch) {
    const id   = putMatch[1]!;
    const body = await req.json() as AppUpdate;
    const app  = repo.update(id, body);
    if (!app) return error(404, "App not found");
    return json(app);
  }

  // DELETE /api/apps/:id — soft delete
  const delMatch = urlPath.match(/^\/api\/apps\/([^/]+)$/);
  if (method === "DELETE" && delMatch) {
    const id = delMatch[1]!;
    repo.delete(id);
    return json({ ok: true });
  }

  return error(404, "Not found");
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function error(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
