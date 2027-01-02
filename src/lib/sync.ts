import "server-only";
import { eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { fetchArxivByIds, fetchArxivPapers, fetchTodaysListing, type ArxivPaper } from "./arxiv";
import { ALL_ASTRO, isAstroCategory } from "./astro";
import { RANGES, type Range } from "./ranges";
import { detexName } from "./tex-names";

export const normalizeName = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s-]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export type SyncResult = {
  fetched: number;
  added: number;
  categories: string[];
  range: Range;
  /** True when we skipped arXiv because the same fetch ran in the last few minutes. */
  cached?: boolean;
  note?: string;
};

// Same range + subfields fetched recently? Don't hit arXiv again (it rate-limits aggressively).
const recent = new Map<string, { at: number; result: SyncResult }>();
const RECENT_MS = 10 * 60_000;

/**
 * Pull astro-ph papers from arXiv and store them. Papers and authors are shared by all accounts;
 * personal state (read/starred/notes) lives in separate tables and is never touched here.
 * `subfields`: astro-ph subfields to fetch; empty = all of astro-ph.
 */
export async function syncFromArxiv({
  range = "today",
  subfields = [],
}: { range?: Range; subfields?: string[] } = {}): Promise<SyncResult> {
  const selected = subfields.filter(isAstroCategory).sort();
  const categories = selected.length > 0 ? selected : [ALL_ASTRO];

  const key = `${range}|${categories.join(",")}`;
  const hit = recent.get(key);
  if (hit && Date.now() - hit.at < RECENT_MS) return { ...hit.result, added: 0, cached: true };

  const days = RANGES[range].days;
  const fetched = days ? await fetchArxivPapers({ categories, days }) : await fetchTodaysListing(categories);
  const added = await savePapers(fetched);

  const result: SyncResult = { fetched: fetched.length, added, categories, range };
  if (range === "today" && fetched.length === 0) {
    result.note =
      'arXiv hasn\'t announced a new listing yet. New papers go out at 20:00 US Eastern, Sunday to Thursday. Try "Last 3 days" to catch up.';
  } else {
    recent.set(key, { at: Date.now(), result });
  }
  return result;
}

/** Upsert papers, authors, and authorship in one transaction with batched statements. Returns # new papers. */
export async function savePapers(fetched: ArxivPaper[]): Promise<number> {
  if (fetched.length === 0) return 0;
  // The same paper can appear twice (e.g. cross-listed); keep one.
  const byId = new Map(fetched.map((p) => [p.id, p]));
  const list = [...byId.values()];

  return db.transaction(async (tx) => {
    const existing = new Set<string>();
    for (const ids of chunks(
      list.map((p) => p.id),
      500,
    )) {
      const rows = await tx.select({ id: schema.papers.id }).from(schema.papers).where(inArray(schema.papers.id, ids));
      rows.forEach((r) => existing.add(r.id));
    }

    for (const batch of chunks(list, 100)) {
      await tx
        .insert(schema.papers)
        .values(
          batch.map((p) => ({
            id: p.id,
            version: p.version,
            title: p.title,
            abstract: p.abstract,
            primaryCategory: p.primaryCategory,
            categories: p.categories,
            absUrl: p.absUrl,
            pdfUrl: p.pdfUrl,
            publishedAt: p.publishedAt,
            arxivUpdatedAt: p.updatedAt,
          })),
        )
        .onConflictDoUpdate({
          target: schema.papers.id,
          // Refresh arXiv metadata only; personal state lives in other tables.
          set: {
            version: sql`excluded.version`,
            title: sql`excluded.title`,
            abstract: sql`excluded.abstract`,
            pdfUrl: sql`excluded.pdf_url`,
            arxivUpdatedAt: sql`coalesce(excluded.arxiv_updated_at, ${schema.papers.arxivUpdatedAt})`,
            updatedAt: new Date(),
          },
        });
    }

    // Authors: insert any new names, then look up ids for all of them.
    const names = new Map<string, string>(); // normalized → display
    for (const p of list) for (const a of p.authors) if (normalizeName(a)) names.set(normalizeName(a), a);
    for (const batch of chunks([...names], 200)) {
      await tx
        .insert(schema.authors)
        .values(batch.map(([normalizedName, name]) => ({ name, normalizedName })))
        .onConflictDoNothing();
    }
    const idByName = new Map<string, number>();
    for (const batch of chunks([...names.keys()], 500)) {
      const rows = await tx
        .select({ id: schema.authors.id, n: schema.authors.normalizedName })
        .from(schema.authors)
        .where(inArray(schema.authors.normalizedName, batch));
      rows.forEach((r) => idByName.set(r.n, r.id));
    }

    // A paper's author list is replaced, not added to, when it's saved again (e.g. fetched from the
    // RSS listing and later from the API), so it never ends up with two copies.
    for (const ids of chunks(
      list.map((p) => p.id),
      500,
    )) {
      await tx.delete(schema.paperAuthors).where(inArray(schema.paperAuthors.paperId, ids));
    }
    const links = list.flatMap((p) =>
      p.authors
        .map((a, position) => ({ paperId: p.id, authorId: idByName.get(normalizeName(a)), position }))
        .filter((l): l is { paperId: string; authorId: number; position: number } => l.authorId != null),
    );
    for (const batch of chunks(links, 300)) {
      await tx.insert(schema.paperAuthors).values(batch).onConflictDoNothing();
    }

    return list.filter((p) => !existing.has(p.id)).length;
  });
}

/**
 * Papers saved before the author-splitting fix can have affiliation fragments as "authors" or two
 * overlapping author lists. Re-download just those papers from the arXiv API to fix them.
 * Returns how many were repaired. Cheap when there's nothing to do (one query).
 */
export async function repairAuthorships(): Promise<number> {
  await repairAuthorNames();
  const rows = await db.all<{ paper_id: string }>(sql`
    select distinct paper_id from (
      select paper_id from paper_authors group by paper_id, position having count(*) > 1
      union
      select pa.paper_id from paper_authors pa join authors a on a.id = pa.author_id
      where a.name like '%(%' or a.name like '%)%'
    )`);
  const ids = rows.map((r) => r.paper_id);
  let repaired = 0;
  for (const batch of chunks(ids, 100)) {
    const fresh = await fetchArxivByIds(batch);
    await savePapers(fresh);
    repaired += fresh.length;
  }
  // Drop author names nobody links to any more (the old fragments).
  await db.run(sql`delete from authors where id not in (select author_id from paper_authors)
    and id not in (select author_id from user_authors)`);
  return repaired;
}

/**
 * Names saved before TeX accents were decoded ("L\'opez" for "López"). Only the display name changes:
 * the normalized name, which links papers and followed authors, already ignores the TeX marks.
 */
async function repairAuthorNames() {
  const rows = await db.all<{ id: number; name: string }>(
    sql`select id, name from authors where instr(name, char(92)) > 0 or instr(name, '{') > 0`,
  );
  for (const r of rows) {
    const name = detexName(r.name);
    if (name !== r.name) await db.update(schema.authors).set({ name }).where(eq(schema.authors.id, r.id));
  }
}

function chunks<T>(arr: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
