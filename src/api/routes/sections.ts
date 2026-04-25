import { AppRepository } from "../../domain/apps/app.repository.ts";
import { StudioRepository } from "../../domain/studio/studio.repository.ts";

const appRepo    = new AppRepository();
const studioRepo = new StudioRepository();

export function handleSections(_req: Request): Response {
  const apps       = appRepo.listVisible();
  const categories = appRepo.listCategories();
  const statuses   = appRepo.listStatuses();
  const meta       = studioRepo.getAll();

  // Build categories map
  const categoriesMap: Record<string, { label: string; icon: string; color: string }> = {};
  for (const cat of categories) {
    categoriesMap[cat.id] = { label: cat.label, icon: cat.icon, color: cat.color };
  }

  // Build statuses map
  const statusesMap: Record<string, { label: string; color: string; badge_style: string }> = {};
  for (const st of statuses) {
    statusesMap[st.id] = { label: st.label, color: st.color, badge_style: st.badge_style };
  }

  const payload = {
    studio: meta,
    apps: apps.map((a) => ({
      id:          a.id,
      slug:        a.slug,
      name:        a.name,
      tagline:     a.tagline,
      description: a.description,
      category:    a.category,
      status:      a.status,
      icon:        a.icon,
      accent:      a.accent,
      url:         a.url,
      github_url:  a.github_url,
      pct:         a.pct,
    })),
    categories: categoriesMap,
    statuses:   statusesMap,
  };

  return new Response(JSON.stringify(payload), {
    headers: {
      "Content-Type":                "application/json",
      "Cache-Control":               "public, max-age=60",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
