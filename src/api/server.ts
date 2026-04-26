import { join } from "path";
import { existsSync } from "fs";
import { handleSections }       from "./routes/sections.ts";
import { handleApps }           from "./routes/apps.ts";
import { handleStudio }         from "./routes/studio.ts";
import { handleEcosystemStatus } from "./routes/ecosystem.ts";
import { handleDockerStatus }   from "./routes/docker.ts";
import { handleForum }          from "./routes/forum.ts";
import { handleAIProviders }    from "../ai/routes/providers.ts";
import { handleAIUsage }        from "../ai/routes/usage.ts";
import { isAuthorized, handleAuthRoutes, purgeExpiredSessions } from "./middleware/auth.ts";

const PUBLIC_DIR = join(import.meta.dir, "../../public");
const ADMIN_DIR  = join(import.meta.dir, "../../admin");

// Static route → file map for the public site
const PUBLIC_ROUTES: Record<string, string> = {
  "/":               "index.html",
  "/self-hosting":   "self-hosting.html",
  "/forum":          "forum/index.html",
};

// Static route → file map for admin pages
const ADMIN_ROUTES: Record<string, string> = {
  "/admin":          "index.html",
  "/admin/":         "index.html",
  "/admin/apps":     "apps.html",
  "/admin/ai":       "ai.html",
  "/admin/settings": "settings.html",
};

// Purge expired sessions once at startup
purgeExpiredSessions();

export function createServer(): ReturnType<typeof Bun.serve> {
  const PORT = parseInt(process.env.PORT ?? "3100", 10);

  const server = Bun.serve({
    port: PORT,
    async fetch(req) {
      const url     = new URL(req.url);
      const path    = url.pathname;

      // ── Health check ───────────────────────────────────────────────────────
      if (path === "/health") {
        return new Response(
          JSON.stringify({ status: "ok", ts: new Date().toISOString() }),
          { headers: { "Content-Type": "application/json" } }
        );
      }

      // ── Auth routes (public) ───────────────────────────────────────────────
      const authResponse = await handleAuthRoutes(req, path);
      if (authResponse) return authResponse;

      // ── Public API ─────────────────────────────────────────────────────────
      if (path === "/api/sections.json" || path === "/api/sections") {
        return handleSections(req);
      }

      // Forum is semi-public: GETs open, writes open (name required), admin actions need auth
      if (path.startsWith("/api/forum/")) {
        return handleForum(req, path);
      }

      // ── Admin-gated API ────────────────────────────────────────────────────
      if (path.startsWith("/api/")) {
        if (!isAuthorized(req)) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }

        if (path === "/api/studio" || path.startsWith("/api/studio/")) {
          return handleStudio(req);
        }

        if (path === "/api/apps" || path.startsWith("/api/apps/")) {
          return handleApps(req, path);
        }

        if (path.startsWith("/api/ai/providers")) {
          return handleAIProviders(req, path);
        }

        if (path.startsWith("/api/ai/usage")) {
          return handleAIUsage(req, path);
        }

        if (path === "/api/ecosystem/status") {
          return handleEcosystemStatus();
        }

        if (path === "/api/ecosystem/docker") {
          return handleDockerStatus();
        }

        return new Response(JSON.stringify({ error: "Not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }

      // ── Admin pages ────────────────────────────────────────────────────────
      if (path.startsWith("/admin")) {
        const filename = ADMIN_ROUTES[path] ?? ADMIN_ROUTES[path.replace(/\/$/, "")] ?? null;
        if (filename) {
          const filePath = join(ADMIN_DIR, filename);
          if (existsSync(filePath)) return serveFile(filePath);
        }
        return new Response("Not found", { status: 404 });
      }

      // ── Public static pages ────────────────────────────────────────────────
      const publicFile = PUBLIC_ROUTES[path];
      if (publicFile) {
        const filePath = join(PUBLIC_DIR, publicFile);
        if (existsSync(filePath)) return serveFile(filePath);
      }

      // ── Public assets (css, js, images, favicon) ───────────────────────────
      const assetPath = join(PUBLIC_DIR, path);
      if (existsSync(assetPath) && !assetPath.includes("..")) {
        return serveFile(assetPath);
      }

      return new Response("Not found", { status: 404 });
    },
  });

  return server;
}

function serveFile(filePath: string): Response {
  const file = Bun.file(filePath);
  return new Response(file);
}
