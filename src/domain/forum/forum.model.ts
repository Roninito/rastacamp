export interface ForumBoard {
  id:           string;
  app_id:       string;
  title:        string;
  description:  string;
  thread_count: number;
  post_count:   number;
  last_post_at: number | null;
  created_at:   number;
  // joined from apps
  app_icon?:    string;
  app_slug?:    string;
  app_status?:  string;
  app_category?: string;
}

export interface ForumThread {
  id:           string;
  board_id:     string;
  title:        string;
  author_name:  string;
  pinned:       number;
  locked:       number;
  reply_count:  number;
  last_post_at: number;
  created_at:   number;
}

export interface ForumPost {
  id:          string;
  thread_id:   string;
  author_name: string;
  body:        string;
  created_at:  number;
  updated_at:  number;
}

export interface ThreadInsert {
  board_id:    string;
  title:       string;
  author_name: string;
  body:        string; // first post body
}

export interface PostInsert {
  thread_id:   string;
  author_name: string;
  body:        string;
}
