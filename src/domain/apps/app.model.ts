export interface App {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  status: string;
  icon: string;
  accent: string;
  url: string;
  github_url: string;
  pct: number;
  sort_order: number;
  visible: number;
  created_at: number;
  updated_at: number;
}

export interface AppCategory {
  id: string;
  label: string;
  icon: string;
  color: string;
}

export interface AppStatus {
  id: string;
  label: string;
  color: string;
  badge_style: string;
}

export type AppInsert = Omit<App, "created_at" | "updated_at">;
export type AppUpdate = Partial<Omit<App, "id" | "created_at" | "updated_at">>;
