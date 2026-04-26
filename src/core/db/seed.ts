import { getDb } from "./connection.ts";

export function seed(): void {
  const db = getDb();

  // ─── Categories ─────────────────────────────────────────────────────────────
  const insertCat = db.prepare(`
    INSERT OR IGNORE INTO categories (id, label, icon, color) VALUES (?, ?, ?, ?)
  `);

  const categories = [
    ["game",   "Games",           "🎮", "#C0392B"],
    ["app",    "Apps",            "⚡", "#F5C518"],
    ["api",    "APIs",            "🔌", "#1DB954"],
    ["tool",   "Developer Tools", "🔧", "#4A90E2"],
    ["media",  "AI / Media",      "🎙", "#9B59B6"],
    ["web",    "Web Platforms",   "🌐", "#F39C12"],
    ["data",   "Data & Services", "📊", "#16A085"],
    ["comm",   "Communication",   "💬", "#2980B9"],
    ["create", "Creative",        "✨", "#E74C3C"],
    ["other",  "Other",           "📦", "#7F8C8D"],
  ] as const;

  for (const [id, label, icon, color] of categories) {
    insertCat.run(id, label, icon, color);
  }

  // ─── Statuses ───────────────────────────────────────────────────────────────
  const insertStatus = db.prepare(`
    INSERT OR IGNORE INTO statuses (id, label, color, badge_style) VALUES (?, ?, ?, ?)
  `);

  const statuses = [
    ["live",     "Live",       "#1DB954", "solid"],
    ["beta",     "Beta",       "#F5C518", "solid"],
    ["active",   "Active",     "#F5C518", "outline"],
    ["progress", "In Progress","#4A90E2", "outline"],
    ["concept",  "Concept",    "#7F8C8D", "outline"],
  ] as const;

  for (const [id, label, color, badge_style] of statuses) {
    insertStatus.run(id, label, color, badge_style);
  }

  // ─── Apps ───────────────────────────────────────────────────────────────────
  const insertApp = db.prepare(`
    INSERT OR IGNORE INTO apps
      (id, slug, name, tagline, description, category, status, icon, accent, url, github_url, pct, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const apps: [string, string, string, string, string, string, string, string, string, string, string, number, number][] = [
    // id, slug, name, tagline, desc, category, status, icon, accent, url, github_url, pct, sort
    ["ronin",        "ronin",        "Ronin",             "AI agent runtime",                     "Bun-based AI agent library for scheduling and executing TypeScript agent task files with memory, cron, MCP, and plugin support.",                                   "tool",   "live",     "🥷", "#F5C518", "https://ronin.rastacamp.com",  "https://github.com/Roninito/ronin", 90,  10],
    ["radio-bun",    "radio-bun",    "Radio Bun",         "Live internet radio & chat",           "A Bun-powered live internet radio server with real-time chat, DJ tools, and stream management.",                                                                     "comm",   "live",     "📻", "#C0392B", "",                             "",                                  85,  20],
    ["whisper",      "whisper",      "Whisper.cpp",       "Local speech-to-text",                 "whisper.cpp integration for local, offline speech transcription. Runs on-device with no API costs.",                                                                 "media",  "live",     "🎙", "#9B59B6", "",                             "",                                  82,  30],
    ["dash",         "dash",         "Dash",              "AI-powered developer dashboard",       "A self-hosted developer dashboard with live plugin system, AI assistant, and project health monitoring.",                                                             "tool",   "live",     "📊", "#4A90E2", "",                             "",                                  85,  40],
    ["svelte-studio","svelte-studio","Svelte Studio",     "Component design environment",         "A visual Svelte component builder and design studio with live preview, theme editor, and export pipeline.",                                                           "web",    "active",   "🎨", "#FF3E00", "",                             "",                                  72,  50],
    ["realm-server", "realm-server", "Realm Server",      "Multiplayer game backend",             "A multiplayer Bun server for real-time game state, player sessions, and in-game economy management.",                                                                 "data",   "active",   "🌍", "#16A085", "",                             "",                                  65,  60],
    ["realm2",       "realm2",       "Realm2",            "Next-gen realm engine",                "The second-generation realm server with improved architecture, persistent world state, and economics.",                                                               "data",   "active",   "🌐", "#1ABC9C", "",                             "",                                  62,  70],
    ["bun-mail",     "bun-mail",     "Bun Mail",          "Self-hosted email client",             "A Bun-native email client and server with IMAP, SMTP, threading, and AI-assisted drafts.",                                                                           "comm",   "active",   "✉️", "#2980B9", "",                             "",                                  60,  80],
    ["ronin-tray",   "ronin-tray",   "RoninTray",         "macOS menubar for Ronin",              "Native macOS menubar app that surfaces Ronin agent status, quick actions, and notifications.",                                                                       "tool",   "active",   "🔔", "#F5C518", "",                             "",                                  55,  90],
    ["story-maker",  "story-maker",  "Story Maker",       "Narrative generation engine",          "AI-powered narrative generator for games and media. Branches story trees, tracks character arcs, exports to multiple formats.",                                      "create", "active",   "📖", "#E74C3C", "",                             "",                                  52, 100],
    ["sar-engine",   "sar-engine",   "SAR Engine",        "Behavior-tree AI engine",              "A desktop behavior-tree AI engine with real-time thought stream monitor, memory injection, and local Ollama reasoning.",                                              "tool",   "active",   "🧠", "#8E44AD", "",                             "",                                  48, 110],
    ["btc-game",     "btc-game",     "BTC Game",          "Bitcoin-themed strategy game",         "A strategy game built around Bitcoin mechanics — mining, trading, and economic warfare with on-chain elements.",                                                      "game",   "active",   "₿",  "#F7931A", "",                             "",                                  45, 120],
    ["linkup",       "linkup",       "Linkup",            "Social connection platform",           "A platform for connecting people around shared projects, skills, and creative goals.",                                                                               "comm",   "active",   "🔗", "#0088CC", "",                             "",                                  55, 125],
    ["rock-hopper",  "rock-hopper",  "Rock Hopper",       "Casual platformer game",               "A pixel-art platformer game with procedurally generated levels, power-ups, and a local co-op mode.",                                                                 "game",   "active",   "🪨", "#27AE60", "",                             "",                                  48, 130],
    ["kiln",         "kiln",         "Kiln",              "Static site builder",                  "A Bun-powered static site generator optimized for portfolios, docs, and marketing sites with hot reload.",                                                            "tool",   "progress", "🔥", "#E67E22", "",                             "",                                  42, 140],
    ["dramatik",     "dramatik",     "Dramatik",          "Screenplay & script editor",           "A focused screenplay editor with AI scene generation, character management, and industry-standard formatting.",                                                       "create", "progress", "🎬", "#C0392B", "",                             "",                                  40, 150],
    ["astra",        "astra",        "Astra",             "Space exploration game",               "A procedurally generated space exploration game with faction diplomacy, economy simulation, and AI crew members.",                                                    "game",   "progress", "🚀", "#3498DB", "",                             "",                                  38, 160],
    ["persona",      "persona",      "Persona",           "Character & persona API",              "An API service for generating rich, consistent AI personas with personality profiles, backstories, and adaptive voice.",                                              "api",    "progress", "🎭", "#9B59B6", "",                             "",                                  35, 170],
    ["moneyjar",     "moneyjar",     "Moneyjar",          "Personal finance tracker",             "Self-hosted personal finance tracker with budget envelopes, spending analytics, and AI-powered savings recommendations.",                                             "data",   "progress", "💰", "#27AE60", "",                             "",                                  32, 180],
    ["renovatio",    "renovatio",    "Renovatio",         "Home renovation planner",              "AI-assisted home renovation planner that generates project timelines, material lists, and contractor briefs.",                                                        "other",  "progress", "🏠", "#95A5A6", "",                             "",                                  30, 190],
    ["ont",          "ont",          "Ont",               "Ontology knowledge graph",             "A local knowledge graph tool for building, querying, and visualizing concept ontologies. The foundation of SAR Coder's reasoning layer.",                             "tool",   "progress", "🕸", "#2C3E50", "",                             "",                                  30, 200],
    ["md-editor",    "md-editor",    "MD Editor",         "Markdown editor & publisher",          "A clean, self-hosted Markdown editor with live preview, frontmatter support, and one-click publishing to static sites.",                                              "tool",   "progress", "📝", "#34495E", "",                             "",                                  30, 210],
    ["foodsafe-api", "foodsafe-api", "FoodSafe API",      "Food safety data API",                 "A REST API for food safety compliance data, ingredient cross-references, and dietary restriction checks.",                                                            "api",    "progress", "🍽", "#1ABC9C", "",                             "",                                  28, 220],
    ["file-sync",    "file-sync",    "File Sync Tool",    "Local file sync daemon",               "A lightweight file sync daemon for keeping project directories mirrored across machines on a local network.",                                                         "comm",   "progress", "🔄", "#95A5A6", "",                             "",                                  25, 230],
    ["gangstar",     "gangstar",     "Gangstar",          "Urban strategy RPG",                   "A text-heavy urban strategy RPG with territory control, crew management, and AI-driven narrative consequences.",                                                      "game",   "concept",  "🔫", "#C0392B", "",                             "",                                  20, 240],
    ["sar-coder",    "sar-coder",    "SAR Coder",         "Autonomous code generation agent",     "Autonomous coding system built on the SAR Chain — concurrent behavior trees, ontological graph context, and self-modifying tree architecture.",                       "tool",   "concept",  "💻", "#4A90E2", "",                             "",                                  18, 250],
    ["elogs",        "elogs",        "Elogs",             "Engineering log platform",             "A structured engineering log platform for capturing decisions, incidents, and learnings across projects.",                                                            "web",    "concept",  "📋", "#7F8C8D", "",                             "",                                  15, 260],
    ["ronin-swift",  "ronin-swift",  "RoninTray Swift",   "Native Swift menubar app",             "A native Swift rewrite of RoninTray for deeper macOS integration, live widgets, and Shortcuts support.",                                                             "other",  "concept",  "🍎", "#7F8C8D", "",                             "",                                  12, 270],
    ["code-summary", "code-summary", "Code Summary",      "Codebase summarization tool",          "AI-powered codebase summarization tool that generates up-to-date context docs for any project directory.",                                                            "tool",   "concept",  "🗂", "#7F8C8D", "",                             "",                                  10, 280],
    ["mngr",         "mngr",         "MNGR",              "Autonomous AI manager engine",         "You don't manage, you report. MNGR runs a SAR behavior tree that orchestrates projects, workers, payouts, and git integrations.",                                    "tool",   "active",   "🧑‍💼","#F5C518","",                             "",                                  70, 285],
    ["dash-plugin",  "dash-plugin",  "Dash Plugin Template","Dash plugin scaffold",              "Official template for building Dash AI plugins — includes dev server, manifest schema, and pub/sub event bus wiring.",                                               "tool",   "active",   "🧩", "#4A90E2", "",                             "",                                  60, 290],
    ["obsidian-dash","obsidian-dash","Obsidian Vault Plugin","Obsidian × Dash integration",      "Obsidian plugin that connects your vault to Dash — surfaces notes in the AI assistant and enables knowledge graph queries.",                                           "tool",   "active",   "🔮", "#9B59B6", "",                             "",                                  58, 295],
  ];

  for (const row of apps) {
    insertApp.run(...row);
  }

  // ─── Studio Metadata ────────────────────────────────────────────────────────
  const insertMeta = db.prepare(`
    INSERT OR IGNORE INTO studio_meta (key, value) VALUES (?, ?)
  `);

  const meta: [string, string][] = [
    ["studio_name",      "RastaCamp"],
    ["studio_tagline",   "Jamaican-American Software Studio · Self-Hosted · Bun Runtime"],
    ["studio_body",      "Building bold, culturally grounded software across games, APIs, platforms, and autonomous AI agents — shipped from home, distributed worldwide."],
    ["hero_eyebrow",     "Jamaican-American Software Studio · Self-Hosted · Bun Runtime"],
    ["hero_title_line1", "Games."],
    ["hero_title_line2", "Tools."],
    ["hero_title_line3", "Agents."],
    ["stat_apps",        "32"],
    ["stat_agents",      "12"],
    ["stat_uptime",      "99.9%"],
    ["contact_email",    "hello@rastacamp.com"],
    ["github_url",       "https://github.com/Roninito/ronin"],
    ["nav_status_text",  "◉ Live"],
  ];

  for (const [key, value] of meta) {
    insertMeta.run(key, value);
  }

  // ─── AI Provider stubs ──────────────────────────────────────────────────────
  const insertProvider = db.prepare(`
    INSERT OR IGNORE INTO ai_providers (id, url) VALUES (?, ?)
  `);

  insertProvider.run("ollama",    process.env.OLLAMA_URL   ?? "http://localhost:11434");
  insertProvider.run("lmstudio", process.env.LMSTUDIO_URL ?? "http://localhost:1234");
  insertProvider.run("anthropic", "https://api.anthropic.com");

  // ─── Forum Boards (one per app, idempotent) ──────────────────────────────────
  ensureForumBoards();

  console.log("[seed] ✓ Categories, statuses, apps, studio_meta, AI providers, forum boards seeded");
}

/** Creates a forum_board for every app that doesn't have one yet. Safe to call any time. */
export function ensureForumBoards(): void {
  const db = getDb();
  const apps = db.query<{ id: string; name: string; tagline: string }, []>(
    "SELECT id, name, tagline FROM apps WHERE id NOT IN (SELECT app_id FROM forum_boards)"
  ).all();

  const insert = db.prepare(
    "INSERT OR IGNORE INTO forum_boards (id, app_id, title, description) VALUES (?, ?, ?, ?)"
  );
  for (const app of apps) {
    insert.run(app.id, app.id, app.name, app.tagline);
  }
  if (apps.length) {
    console.log(`[forum] ✓ Created ${apps.length} board(s) for new apps`);
  }
}

// Run directly: bun run src/core/db/seed.ts
if (import.meta.main) {
  seed();
}
