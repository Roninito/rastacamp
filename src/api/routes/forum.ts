import { forumRepo } from "../../domain/forum/forum.repository.ts";
import { isAuthorized } from "../middleware/auth.ts";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function err(msg: string, status = 400): Response {
  return json({ error: msg }, status);
}

export async function handleForum(req: Request, path: string): Promise<Response> {
  const method = req.method;

  // GET /api/forum/boards
  if (method === "GET" && path === "/api/forum/boards") {
    return json(forumRepo.listBoards());
  }

  // GET /api/forum/boards/:boardId
  const boardMatch = path.match(/^\/api\/forum\/boards\/([^/]+)$/);
  if (method === "GET" && boardMatch) {
    const board = forumRepo.getBoard(boardMatch[1]!) ??
                  forumRepo.getBoardByAppSlug(boardMatch[1]!);
    if (!board) return err("Board not found", 404);
    const threads = forumRepo.listThreads(board.id);
    return json({ board, threads });
  }

  // POST /api/forum/boards/:boardId/threads  — create thread
  const newThreadMatch = path.match(/^\/api\/forum\/boards\/([^/]+)\/threads$/);
  if (method === "POST" && newThreadMatch) {
    const board = forumRepo.getBoard(newThreadMatch[1]!) ??
                  forumRepo.getBoardByAppSlug(newThreadMatch[1]!);
    if (!board) return err("Board not found", 404);
    const body = await req.json() as Record<string, string>;
    const title       = body.title?.trim();
    const author_name = (body.author_name?.trim()) || "Anonymous";
    const postBody    = body.body?.trim();
    if (!title)    return err("title is required");
    if (!postBody) return err("body is required");
    try {
      const thread = forumRepo.createThread({
        board_id: board.id, title, author_name, body: postBody,
      });
      return json(thread, 201);
    } catch (e) {
      return err(e instanceof Error ? e.message : "Failed to create thread", 500);
    }
  }

  // GET /api/forum/threads/:threadId
  const threadMatch = path.match(/^\/api\/forum\/threads\/([^/]+)$/);
  if (method === "GET" && threadMatch) {
    const thread = forumRepo.getThread(threadMatch[1]!);
    if (!thread) return err("Thread not found", 404);
    const posts = forumRepo.listPosts(thread.id);
    const board = forumRepo.getBoard(thread.board_id);
    return json({ thread, posts, board });
  }

  // POST /api/forum/threads/:threadId/posts  — reply
  const replyMatch = path.match(/^\/api\/forum\/threads\/([^/]+)\/posts$/);
  if (method === "POST" && replyMatch) {
    const thread = forumRepo.getThread(replyMatch[1]!);
    if (!thread) return err("Thread not found", 404);
    if (thread.locked) return err("Thread is locked", 403);
    const body = await req.json() as Record<string, string>;
    const author_name = (body.author_name?.trim()) || "Anonymous";
    const postBody    = body.body?.trim();
    if (!postBody) return err("body is required");
    try {
      const post = forumRepo.createPost({
        thread_id: thread.id, author_name, body: postBody,
      });
      return json(post, 201);
    } catch (e) {
      return err(e instanceof Error ? e.message : "Failed to post", 500);
    }
  }

  // ── Admin-only actions ────────────────────────────────────────────────────

  if (!isAuthorized(req)) return err("Unauthorized", 401);

  // PUT /api/forum/threads/:threadId  — pin / lock
  if (method === "PUT" && threadMatch) {
    const body = await req.json() as Record<string, unknown>;
    if (typeof body.pinned  === "number") forumRepo.pinThread(threadMatch[1]!, body.pinned === 1);
    if (typeof body.locked  === "number") forumRepo.lockThread(threadMatch[1]!, body.locked === 1);
    return json({ ok: true });
  }

  // DELETE /api/forum/threads/:threadId
  if (method === "DELETE" && threadMatch) {
    forumRepo.deleteThread(threadMatch[1]!);
    return json({ ok: true });
  }

  // DELETE /api/forum/posts/:postId
  const postMatch = path.match(/^\/api\/forum\/posts\/([^/]+)$/);
  if (method === "DELETE" && postMatch) {
    forumRepo.deletePost(postMatch[1]!);
    return json({ ok: true });
  }

  return err("Not found", 404);
}
