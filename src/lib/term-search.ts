import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { getLocalDigests } from "./digests";
import type { LocalDigest } from "./local-digest";
import { plainText } from "./local-digest";
import { escapeRegex } from "./relevance";
import type { TermKind } from "./terms";

export type TermHit = {
  id: string;
  title: string;
  abstract: string;
  publishedAt: Date;
  authors: { id: number; name: string }[];
  authorCount: number;
  status: "new" | "read" | "skipped";
  starred: boolean;
  queued: boolean;
  inProgress: boolean;
  /** You've annotated it or written notes on it. */
  annotated: boolean;
  /** How central the term is to this paper; only for ordering. */
  score: number;
  /** A sentence from the abstract that mentions the term, if one does. */
  snippet: string | null;
  digest: LocalDigest;
};

const { papers, userPapers, paperAuthors, authors } = schema;

const digestList = (d: LocalDigest, kind: TermKind) =>
  kind === "method"
    ? d.methods.approach
    : kind === "ml"
      ? d.methods.machineLearning
      : kind === "data"
        ? d.methods.data
        : kind === "software"
          ? d.methods.software
          : d.keywords;

/**
 * Every paper in the library that's about `term`, most relevant first. `newest` is the most recent
 * paper in the whole library, which the time filters count back from (so "last day" means the latest
 * listing you fetched, even if you haven't fetched today).
 */
export async function searchTerm(userId: string, term: string, kind: TermKind = "term") {
  const needle = term.trim();
  if (!needle) return { hits: [] as TermHit[], newest: null };

  const rows = await db
    .select({
      id: papers.id,
      title: papers.title,
      abstract: papers.abstract,
      publishedAt: papers.publishedAt,
      status: sql<"new" | "read" | "skipped">`coalesce(${userPapers.status}, 'new')`,
      starred: sql<boolean>`coalesce(${userPapers.starred}, 0)`.mapWith(Boolean),
      queued: sql<boolean>`${userPapers.queuedAt} is not null`.mapWith(Boolean),
      inProgress: sql<boolean>`${userPapers.startedAt} is not null`.mapWith(Boolean),
      annotated: sql<boolean>`(exists (select 1 from ${schema.annotations} a where a.paper_id = ${papers.id} and a.user_id = ${userId})
        or exists (select 1 from ${schema.notes} n where n.paper_id = ${papers.id} and n.user_id = ${userId} and trim(n.body) != ''))`.mapWith(Boolean),
    })
    .from(papers)
    .leftJoin(userPapers, and(eq(userPapers.paperId, papers.id), eq(userPapers.userId, userId)));

  const digests = await getLocalDigests(rows);
  const lower = needle.toLowerCase();
  // Whole word/phrase, any case; "M dwarf" also finds "M dwarfs" and "M-dwarf".
  const words = needle.split(/[\s-]+/).filter(Boolean).map(escapeRegex);
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${words.join("[\\s-]+")}(?:s|es)?(?![\\p{L}\\p{N}])`, "giu");

  const hits: Omit<TermHit, "authors" | "authorCount">[] = [];
  for (const r of rows) {
    const digest = digests.get(r.id)!;
    const listed = digestList(digest, kind).some((t) => t.toLowerCase() === lower);
    const title = plainText(r.title);
    const abstract = plainText(r.abstract);
    const inTitle = kind === "term" ? (title.match(re)?.length ?? 0) : 0;
    const inAbstract = kind === "term" ? (abstract.match(re)?.length ?? 0) : 0;
    if (!listed && !inTitle && !inAbstract) continue;

    const snippet =
      kind === "term"
        ? (abstract.split(/(?<=[.!?])\s+(?=[A-Z])/).find((s) => {
            re.lastIndex = 0;
            return re.test(s);
          }) ?? null)
        : null;

    hits.push({
      ...r,
      score: (listed ? 5 : 0) + inTitle * 4 + Math.min(inAbstract, 5),
      snippet,
      digest,
    });
  }
  hits.sort((a, b) => b.score - a.score || b.publishedAt.getTime() - a.publishedAt.getTime());

  // Attach the first few authors.
  const authorMap = new Map<string, { id: number; name: string }[]>();
  const counts = new Map<string, number>();
  const ids = hits.map((h) => h.id);
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    const list = await db
      .select({ paperId: paperAuthors.paperId, id: authors.id, name: authors.name, position: paperAuthors.position })
      .from(paperAuthors)
      .innerJoin(authors, eq(authors.id, paperAuthors.authorId))
      .where(inArray(paperAuthors.paperId, chunk))
      .orderBy(asc(paperAuthors.position));
    for (const a of list) {
      counts.set(a.paperId, (counts.get(a.paperId) ?? 0) + 1);
      const cur = authorMap.get(a.paperId) ?? [];
      if (cur.length < 6) cur.push({ id: a.id, name: a.name });
      authorMap.set(a.paperId, cur);
    }
  }

  const newest = rows.reduce<Date | null>((m, r) => (!m || r.publishedAt > m ? r.publishedAt : m), null);
  return {
    hits: hits.map((h) => ({ ...h, authors: authorMap.get(h.id) ?? [], authorCount: counts.get(h.id) ?? 0 })),
    newest,
  };
}

/** Key terms that show up alongside `term` in these papers, for exploring. */
export function relatedTerms(hits: TermHit[], term: string) {
  const lower = term.trim().toLowerCase();
  const together = new Map<string, number>();
  for (const h of hits) {
    for (const k of h.digest.keywords) {
      if (k.toLowerCase() === lower) continue;
      together.set(k, (together.get(k) ?? 0) + 1);
    }
  }
  return [...together]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([term, count]) => ({ term, count }));
}
