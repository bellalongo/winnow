import "server-only";
import { and, eq, inArray, isNotNull, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { getLocalDigests } from "./digests";
import { getInterests } from "./feed";

/**
 * Keywords to suggest: key terms that keep coming up in the papers you've saved (read, starred,
 * on To read, added, or annotated) and that aren't already your keywords. Stronger signals count more.
 */
export async function recommendedTerms(userId: string, limit = 12): Promise<{ term: string; count: number }[]> {
  const up = schema.userPapers;
  const [states, annotated, noted, { keywords }] = await Promise.all([
    db
      .select({ paperId: up.paperId, status: up.status, starred: up.starred, queuedAt: up.queuedAt, startedAt: up.startedAt, addedAt: up.addedAt })
      .from(up)
      .where(and(eq(up.userId, userId), or(eq(up.status, "read"), eq(up.starred, true), isNotNull(up.queuedAt), isNotNull(up.startedAt), isNotNull(up.addedAt)))),
    db.selectDistinct({ paperId: schema.annotations.paperId }).from(schema.annotations).where(eq(schema.annotations.userId, userId)),
    db.select({ paperId: schema.notes.paperId, body: schema.notes.body }).from(schema.notes).where(eq(schema.notes.userId, userId)),
    getInterests(userId),
  ]);

  // How much each saved paper says about your interests.
  const weight = new Map<string, number>();
  const bump = (id: string, w: number) => weight.set(id, Math.max(weight.get(id) ?? 0, w));
  for (const s of states) bump(s.paperId, s.starred || s.addedAt ? 2 : s.status === "read" ? 1.5 : 1);
  for (const a of annotated) bump(a.paperId, 2);
  for (const n of noted) if (n.body.trim()) bump(n.paperId, 2);
  if (weight.size === 0) return [];

  const rows = await db
    .select({ id: schema.papers.id, title: schema.papers.title, abstract: schema.papers.abstract })
    .from(schema.papers)
    .where(inArray(schema.papers.id, [...weight.keys()]));
  const digests = await getLocalDigests(rows);

  const mine = keywords.map((k) => k.toLowerCase());
  const tally = new Map<string, { term: string; score: number; count: number }>();
  for (const [id, d] of digests) {
    for (const term of d.keywords) {
      const key = term.toLowerCase().replace(/(?<=\w{3})(es|s)$/, ""); // companion = companions
      if (mine.some((k) => k === key || key.includes(k) || k.includes(key))) continue;
      const t = tally.get(key) ?? { term, score: 0, count: 0 };
      t.score += weight.get(id) ?? 1;
      t.count += 1;
      tally.set(key, t);
    }
  }
  // Terms shared by several saved papers first; then single-paper terms to fill the list.
  return [...tally.values()]
    .sort((a, b) => Number(b.count > 1) - Number(a.count > 1) || b.score - a.score || b.count - a.count || a.term.localeCompare(b.term))
    .slice(0, limit)
    .map(({ term, count }) => ({ term, count }));
}
