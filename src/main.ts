import { getDb } from "./core/db/connection.ts";
import { seed, ensureForumBoards } from "./core/db/seed.ts";
import { createServer }     from "./api/server.ts";
import { initModelRouter }  from "./ai/ModelRouter.ts";

// ─── Boot ─────────────────────────────────────────────────────────────────────

const db = getDb();

const appCount = (db.query<{ c: number }, []>("SELECT COUNT(*) as c FROM apps").get())?.c ?? 0;
if (appCount === 0) {
  console.log("[rastacamp] Fresh install — seeding database...");
  seed();
} else {
  // Ensure forum boards exist for all apps (idempotent, handles new apps added later)
  ensureForumBoards();
}

// Start HTTP server
const server = createServer();
const port   = server.port;

console.log(`[rastacamp] ◉ Server live → http://localhost:${port}`);
console.log(`[rastacamp]   Public site  → http://localhost:${port}/`);
console.log(`[rastacamp]   Admin panel  → http://localhost:${port}/admin`);
console.log(`[rastacamp]   Sections API → http://localhost:${port}/api/sections.json`);
console.log(`[rastacamp]   Health check → http://localhost:${port}/health`);

// Detect AI providers (non-blocking)
initModelRouter().catch((err) => {
  console.warn("[AI] Provider detection failed:", err);
});
