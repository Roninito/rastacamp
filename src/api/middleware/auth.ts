import { getDb } from "../../core/db/connection.ts";
import { randomBytes } from "crypto";

const ADMIN_KEY = process.env.ADMIN_KEY ?? "dev-key-change-me";
const SESSION_TTL_SECS = 60 * 60 * 8; // 8 hours

export function isAuthorized(req: Request): boolean {
  const authHeader = req.headers.get("Authorization") ?? "";

  // Bearer token check (API key or session token)
  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token === ADMIN_KEY) return true;
    return isValidSession(token);
  }

  // Cookie-based session for browser requests
  const cookie = req.headers.get("Cookie") ?? "";
  const match  = cookie.match(/rc_session=([^;]+)/);
  if (match?.[1]) return isValidSession(match[1]);

  return false;
}

function isValidSession(token: string): boolean {
  const row = getDb()
    .query<{ expires_at: number }, [string]>(
      "SELECT expires_at FROM sessions WHERE token = ?"
    )
    .get(token);
  return !!row && row.expires_at > Math.floor(Date.now() / 1000);
}

export function createSession(): string {
  const token     = randomBytes(32).toString("hex");
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECS;
  getDb()
    .prepare("INSERT INTO sessions (token, expires_at) VALUES (?, ?)")
    .run(token, expiresAt);
  return token;
}

export function deleteSession(token: string): void {
  getDb().prepare("DELETE FROM sessions WHERE token = ?").run(token);
}

export function purgeExpiredSessions(): void {
  getDb()
    .prepare("DELETE FROM sessions WHERE expires_at < unixepoch()")
    .run();
}

export async function handleAuthRoutes(req: Request, urlPath: string): Promise<Response | null> {
  if (req.method === "POST" && urlPath === "/api/auth/login") {
    return handleLogin(req);
  }
  if (req.method === "POST" && urlPath === "/api/auth/logout") {
    return handleLogout(req);
  }
  return null;
}

async function handleLogin(req: Request): Promise<Response> {
  let key: string | undefined;
  try {
    const body = await req.json() as { key?: string };
    key = body.key;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  if (key !== ADMIN_KEY) {
    return json({ error: "Invalid key" }, 401);
  }

  const token = createSession();
  return new Response(JSON.stringify({ token }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie":   `rc_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_TTL_SECS}`,
    },
  });
}

async function handleLogout(req: Request): Promise<Response> {
  const cookie = req.headers.get("Cookie") ?? "";
  const match  = cookie.match(/rc_session=([^;]+)/);
  if (match?.[1]) deleteSession(match[1]);

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie":   `rc_session=; Path=/; HttpOnly; Max-Age=0`,
    },
  });
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
