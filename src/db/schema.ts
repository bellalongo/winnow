import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { user } from "./auth-schema";

// Better Auth tables (user, session, account, verification). Regenerate with:
//   npx auth@latest generate --config src/lib/auth.ts --output src/db/auth-schema.ts
export * from "./auth-schema";

const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`)
    .$onUpdate(() => new Date()),
};

// ---------------------------------------------------------------------------
// Shared arXiv data: the same for every account.
// ---------------------------------------------------------------------------

/** A paper pulled from arXiv. `id` is the arXiv id without version, e.g. "2412.01234". */
export const papers = sqliteTable("papers", {
  id: text("id").primaryKey(),
  version: text("version"),
  title: text("title").notNull(),
  abstract: text("abstract").notNull(),
  primaryCategory: text("primary_category"),
  categories: text("categories", { mode: "json" }).$type<string[]>().notNull().default([]),
  absUrl: text("abs_url").notNull(),
  pdfUrl: text("pdf_url"),
  publishedAt: integer("published_at", { mode: "timestamp" }).notNull(),
  arxivUpdatedAt: integer("arxiv_updated_at", { mode: "timestamp" }),
  ...timestamps,
});

/** Authors are de-duplicated by normalized name. */
export const authors = sqliteTable(
  "authors",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("authors_normalized_name_idx").on(t.normalizedName)],
);

export const paperAuthors = sqliteTable(
  "paper_authors",
  {
    paperId: text("paper_id")
      .notNull()
      .references(() => papers.id, { onDelete: "cascade" }),
    authorId: integer("author_id")
      .notNull()
      .references(() => authors.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
  },
  (t) => [primaryKey({ columns: [t.paperId, t.authorId] })],
);

export type PaperFigure = {
  id: string; // LaTeXML id, e.g. "S3.F2"
  label: string; // "Figure 2"
  caption: string;
  imageUrl: string;
  /** How many times the paper's own text refers to this figure. */
  refCount: number;
};
export type PaperMethods = { approach: string[]; machineLearning: string[]; data: string[]; software?: string[] };

/**
 * Figures (from arXiv's HTML version) and an AI summary, keywords, and methods.
 * Paper-level, so generated once and shared by every account.
 */
export const paperInsights = sqliteTable("paper_insights", {
  paperId: text("paper_id")
    .primaryKey()
    .references(() => papers.id, { onDelete: "cascade" }),
  /** false when arXiv has no HTML version (figures unavailable, AI used the abstract only). */
  hasHtml: integer("has_html", { mode: "boolean" }).notNull(),
  figures: text("figures", { mode: "json" }).$type<PaperFigure[]>().notNull().default([]),
  summary: text("summary", { mode: "json" }).$type<string[]>(),
  keywords: text("keywords", { mode: "json" }).$type<string[]>(),
  methods: text("methods", { mode: "json" }).$type<PaperMethods>(),
  model: text("model"),
  /** Free key terms + methods computed from the full text (no AI), when arXiv has an HTML version. */
  textKeywords: text("text_keywords", { mode: "json" }).$type<string[]>(),
  textMethods: text("text_methods", { mode: "json" }).$type<PaperMethods>(),
  /** Why the AI part is missing, if it is (e.g. no API credentials). Retried later. */
  aiError: text("ai_error"),
  ...timestamps,
});

// ---------------------------------------------------------------------------
// Per-account data.
// ---------------------------------------------------------------------------

const userId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

/** Your state for a paper. No row = you haven't touched it (treated as "new"). */
export const userPapers = sqliteTable(
  "user_papers",
  {
    userId: userId(),
    paperId: text("paper_id")
      .notNull()
      .references(() => papers.id, { onDelete: "cascade" }),
    /** new → not looked at yet; read → you read it; skipped → dismissed. */
    status: text("status", { enum: ["new", "read", "skipped"] }).notNull().default("new"),
    starred: integer("starred", { mode: "boolean" }).notNull().default(false),
    readAt: integer("read_at", { mode: "timestamp" }),
    /** Set when you add the paper to your "To read" list; cleared when you read or remove it. */
    queuedAt: integer("queued_at", { mode: "timestamp" }),
    /** Set when you mark the paper "In progress" (never automatically); cleared when you read, skip, or queue it. */
    startedAt: integer("started_at", { mode: "timestamp" }),
    /** Set when you add the paper yourself (by arXiv link or ID), so it shows in My papers. */
    addedAt: integer("added_at", { mode: "timestamp" }),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.userId, t.paperId] })],
);

/** Where you were in a paper's PDF, so it reopens at the same spot. */
export const readingPositions = sqliteTable(
  "reading_positions",
  {
    userId: userId(),
    paperId: text("paper_id")
      .notNull()
      .references(() => papers.id, { onDelete: "cascade" }),
    page: integer("page").notNull(),
    /** How far down that page the top of the view was, 0–1 (so zoom doesn't matter). */
    offset: real("offset").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [primaryKey({ columns: [t.userId, t.paperId] })],
);

/** Authors you've flagged as someone you should recognize. */
export const userAuthors = sqliteTable(
  "user_authors",
  {
    userId: userId(),
    authorId: integer("author_id")
      .notNull()
      .references(() => authors.id, { onDelete: "cascade" }),
    flagged: integer("flagged", { mode: "boolean" }).notNull().default(false),
    note: text("note"),
    ...timestamps,
  },
  (t) => [primaryKey({ columns: [t.userId, t.authorId] })],
);

/** Your notes on a paper. Multiple notes per paper allowed. */
export const notes = sqliteTable(
  "notes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: userId(),
    paperId: text("paper_id")
      .notNull()
      .references(() => papers.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    ...timestamps,
  },
  (t) => [index("notes_user_paper_idx").on(t.userId, t.paperId)],
);

/** A rectangle on a PDF page, as fractions (0–1) of the page size so it survives zooming. */
export type AnnotationRect = { page: number; x: number; y: number; w: number; h: number };
/**
 * Four color *slots*. What each slot looks like comes from your palette (see lib/palettes.ts),
 * so switching palettes recolors everything you've already marked.
 */
export const HIGHLIGHT_COLORS = ["yellow", "green", "blue", "pink"] as const;
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number];
export const ANNOTATION_KINDS = ["highlight", "sticky"] as const;
export type AnnotationKind = (typeof ANNOTATION_KINDS)[number];

/**
 * A highlight on a paper's PDF (optionally with your comment), or a sticky note pinned to a spot
 * on a page (kind = "sticky": one zero-size rect for its position, empty quote, text in comment).
 */
export const annotations = sqliteTable(
  "annotations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: userId(),
    paperId: text("paper_id")
      .notNull()
      .references(() => papers.id, { onDelete: "cascade" }),
    /** First page the highlight is on (1-based), for sorting and jumping. */
    page: integer("page").notNull(),
    rects: text("rects", { mode: "json" }).$type<AnnotationRect[]>().notNull(),
    /** The highlighted text. */
    quote: text("quote").notNull(),
    comment: text("comment"),
    color: text("color", { enum: HIGHLIGHT_COLORS }).notNull().default("yellow"),
    kind: text("kind", { enum: ANNOTATION_KINDS }).notNull().default("highlight"),
    ...timestamps,
  },
  (t) => [index("annotations_user_paper_idx").on(t.userId, t.paperId)],
);

/** Key terms you saved while reading, with their definition (found in the paper, editable). */
export const savedTerms = sqliteTable(
  "saved_terms",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: userId(),
    paperId: text("paper_id")
      .notNull()
      .references(() => papers.id, { onDelete: "cascade" }),
    term: text("term").notNull(),
    /** What an acronym stands for, spelled out in the paper ("PNS" → "proto-neutron star"). */
    expansion: text("expansion"),
    definition: text("definition"),
    /** Where the definition came from: the paper, the Unified Astronomy Thesaurus, Wikipedia, or you. */
    source: text("source", { enum: ["paper", "uat", "wikipedia", "you"] }),
    /** The sentence in the paper where the term is defined or first used. */
    context: text("context"),
    /** Page of that sentence (1-based). */
    page: integer("page"),
    ...timestamps,
  },
  (t) => [index("saved_terms_user_idx").on(t.userId, t.paperId)],
);
export type SavedTerm = typeof savedTerms.$inferSelect;

/** What you care about: astro-ph subfields to pull from, and keywords to rank by. */
export const interests = sqliteTable(
  "interests",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: userId(),
    kind: text("kind", { enum: ["category", "keyword"] }).notNull(),
    value: text("value").notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("interests_user_kind_value_idx").on(t.userId, t.kind, t.value)],
);

export type Paper = typeof papers.$inferSelect;
export type UserPaper = typeof userPapers.$inferSelect;
export type Author = typeof authors.$inferSelect;
export type Note = typeof notes.$inferSelect;
export type Annotation = typeof annotations.$inferSelect;
export type PaperInsights = typeof paperInsights.$inferSelect;
export type Interest = typeof interests.$inferSelect;

export const APPEARANCE_MODES = ["system", "light", "dark"] as const;
/** Paranal colormaps (github.com/granttremblay/Paranal_Colormaps). */
export const THEMES = ["twilight", "dawn", "morning", "daylight", "noon", "dusk", "sunset", "midnight"] as const;
export const PALETTES = ["classic", "pastel", "vivid", "earth", "colorblind"] as const;
export type AppearanceMode = (typeof APPEARANCE_MODES)[number];
export type Theme = (typeof THEMES)[number];
export type Palette = (typeof PALETTES)[number];

/** Account settings: appearance and highlight palette. No row = defaults. */
export const userSettings = sqliteTable("user_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  mode: text("mode", { enum: APPEARANCE_MODES }).notNull().default("system"),
  theme: text("theme", { enum: THEMES }).notNull().default("twilight"),
  palette: text("palette", { enum: PALETTES }).notNull().default("classic"),
  /** When you finished or skipped the welcome tour; null = show it. */
  tutorialSeenAt: integer("tutorial_seen_at", { mode: "timestamp" }),
  ...timestamps,
});

export type UserSettings = typeof userSettings.$inferSelect;

/**
 * Public profile for an author, looked up on OpenAlex by name (institution, research topics).
 * Shared by all accounts; refreshed after a month. externalId null = no match found.
 */
export const authorProfiles = sqliteTable("author_profiles", {
  authorId: integer("author_id")
    .primaryKey()
    .references(() => authors.id, { onDelete: "cascade" }),
  externalId: text("external_id"),
  displayName: text("display_name"),
  institutions: text("institutions", { mode: "json" }).$type<string[]>().notNull().default([]),
  topics: text("topics", { mode: "json" }).$type<string[]>().notNull().default([]),
  worksCount: integer("works_count"),
  citedBy: integer("cited_by"),
  hIndex: integer("h_index"),
  url: text("url"),
  /** "likely" = exact name and an astronomy profile; "possible" = weaker name match. */
  confidence: text("confidence", { enum: ["likely", "possible"] }),
  fetchedAt: integer("fetched_at", { mode: "timestamp" }).notNull(),
});

export type AuthorProfile = typeof authorProfiles.$inferSelect;
