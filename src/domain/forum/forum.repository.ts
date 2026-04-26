import { getDb } from "../../core/db/connection.ts";
import type {
  ForumBoard, ForumThread, ForumPost,
  ThreadInsert, PostInsert,
} from "./forum.model.ts";

function shortId(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 12);
}

export class ForumRepository {
  // ── Boards ────────────────────────────────────────────────────────────────

  listBoards(): ForumBoard[] {
    return getDb().query<ForumBoard, []>(`
      SELECT fb.*, a.icon AS app_icon, a.slug AS app_slug,
             a.status AS app_status, a.category AS app_category
      FROM forum_boards fb
      JOIN apps a ON a.id = fb.app_id
      ORDER BY fb.last_post_at DESC NULLS LAST, a.sort_order ASC
    `).all();
  }

  getBoard(boardId: string): ForumBoard | null {
    return getDb().query<ForumBoard, [string]>(`
      SELECT fb.*, a.icon AS app_icon, a.slug AS app_slug,
             a.status AS app_status, a.category AS app_category
      FROM forum_boards fb
      JOIN apps a ON a.id = fb.app_id
      WHERE fb.id = ?
    `).get(boardId) ?? null;
  }

  getBoardByAppSlug(slug: string): ForumBoard | null {
    return getDb().query<ForumBoard, [string]>(`
      SELECT fb.*, a.icon AS app_icon, a.slug AS app_slug,
             a.status AS app_status, a.category AS app_category
      FROM forum_boards fb
      JOIN apps a ON a.id = fb.app_id
      WHERE a.slug = ?
    `).get(slug) ?? null;
  }

  // ── Threads ───────────────────────────────────────────────────────────────

  listThreads(boardId: string): ForumThread[] {
    return getDb().query<ForumThread, [string]>(`
      SELECT * FROM forum_threads
      WHERE board_id = ?
      ORDER BY pinned DESC, last_post_at DESC
    `).all(boardId);
  }

  getThread(threadId: string): ForumThread | null {
    return getDb().query<ForumThread, [string]>(
      "SELECT * FROM forum_threads WHERE id = ?"
    ).get(threadId) ?? null;
  }

  createThread(data: ThreadInsert): ForumThread {
    const db = getDb();
    const threadId = shortId();
    const postId   = shortId();

    db.prepare(`
      INSERT INTO forum_threads (id, board_id, title, author_name)
      VALUES (?, ?, ?, ?)
    `).run(threadId, data.board_id, data.title, data.author_name);

    // Insert the opening post
    db.prepare(`
      INSERT INTO forum_posts (id, thread_id, author_name, body)
      VALUES (?, ?, ?, ?)
    `).run(postId, threadId, data.author_name, data.body);

    // Update board counters
    db.prepare(`
      UPDATE forum_boards
      SET thread_count = thread_count + 1,
          post_count   = post_count + 1,
          last_post_at = unixepoch()
      WHERE id = ?
    `).run(data.board_id);

    return this.getThread(threadId)!;
  }

  pinThread(threadId: string, pinned: boolean): void {
    getDb().prepare("UPDATE forum_threads SET pinned = ? WHERE id = ?")
      .run(pinned ? 1 : 0, threadId);
  }

  lockThread(threadId: string, locked: boolean): void {
    getDb().prepare("UPDATE forum_threads SET locked = ? WHERE id = ?")
      .run(locked ? 1 : 0, threadId);
  }

  deleteThread(threadId: string): void {
    const db = getDb();
    const thread = this.getThread(threadId);
    if (!thread) return;
    const postCount = thread.reply_count + 1;
    db.prepare("DELETE FROM forum_posts  WHERE thread_id = ?").run(threadId);
    db.prepare("DELETE FROM forum_threads WHERE id = ?").run(threadId);
    db.prepare(`
      UPDATE forum_boards
      SET thread_count = MAX(0, thread_count - 1),
          post_count   = MAX(0, post_count - ?)
      WHERE id = ?
    `).run(postCount, thread.board_id);
  }

  // ── Posts ─────────────────────────────────────────────────────────────────

  listPosts(threadId: string): ForumPost[] {
    return getDb().query<ForumPost, [string]>(
      "SELECT * FROM forum_posts WHERE thread_id = ? ORDER BY created_at ASC"
    ).all(threadId);
  }

  createPost(data: PostInsert): ForumPost {
    const db = getDb();
    const thread = this.getThread(data.thread_id);
    if (!thread) throw new Error("Thread not found");
    if (thread.locked) throw new Error("Thread is locked");

    const postId = shortId();
    db.prepare(`
      INSERT INTO forum_posts (id, thread_id, author_name, body)
      VALUES (?, ?, ?, ?)
    `).run(postId, data.thread_id, data.author_name, data.body);

    db.prepare(`
      UPDATE forum_threads
      SET reply_count = reply_count + 1, last_post_at = unixepoch()
      WHERE id = ?
    `).run(data.thread_id);

    db.prepare(`
      UPDATE forum_boards
      SET post_count = post_count + 1, last_post_at = unixepoch()
      WHERE id = ?
    `).run(thread.board_id);

    return db.query<ForumPost, [string]>(
      "SELECT * FROM forum_posts WHERE id = ?"
    ).get(postId)!;
  }

  deletePost(postId: string): void {
    const db = getDb();
    const post = db.query<ForumPost, [string]>(
      "SELECT * FROM forum_posts WHERE id = ?"
    ).get(postId);
    if (!post) return;
    const thread = this.getThread(post.thread_id);
    db.prepare("DELETE FROM forum_posts WHERE id = ?").run(postId);
    if (thread) {
      db.prepare(`
        UPDATE forum_threads SET reply_count = MAX(0, reply_count - 1) WHERE id = ?
      `).run(thread.id);
      db.prepare(`
        UPDATE forum_boards SET post_count = MAX(0, post_count - 1) WHERE id = ?
      `).run(thread.board_id);
    }
  }
}

export const forumRepo = new ForumRepository();
