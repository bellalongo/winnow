"use server";

import { revalidatePath } from "next/cache";
import { and, eq, not, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { isAstroCategory } from "@/lib/astro";
import { getInterests } from "@/lib/feed";
import { isRange, type Range } from "@/lib/ranges";
import { requireUser } from "@/lib/session";
import { repairAuthorships, syncFromArxiv } from "@/lib/sync";

export async function fetchPapers(range: Range) {
  const user = await requireUser();
  const { categories } = await getInterests(user.id);
  // Already-saved papers are skipped, so overlapping ranges are harmless.
  const result = await syncFromArxiv({ range: isRange(range) ? range : "today", subfields: categories });
  // Fix papers saved with broken author lists by older versions (no-op once they're fixed).
  await repairAuthorships().catch((e) => console.warn("Author repair skipped:", e instanceof Error ? e.message : e));
  revalidatePath("/", "layout");
  return result;
}

export async function addKeyword(formData: FormData) {
  const user = await requireUser();
  const value = String(formData.get("value") ?? "").trim();
  if (!value) return;
  await db.insert(schema.interests).values({ userId: user.id, kind: "keyword", value }).onConflictDoNothing();
  revalidatePath("/", "layout");
}

/** Turn an astro-ph subcategory on or off. None selected means all of astro-ph. */
export async function toggleCategory(code: string) {
  const user = await requireUser();
  if (!isAstroCategory(code)) return;
  const match = and(
    eq(schema.interests.userId, user.id),
    eq(schema.interests.kind, "category"),
    eq(schema.interests.value, code),
  );
  const deleted = await db.delete(schema.interests).where(match).returning({ id: schema.interests.id });
  if (deleted.length === 0) await db.insert(schema.interests).values({ userId: user.id, kind: "category", value: code });
  revalidatePath("/", "layout");
}

export async function removeInterest(id: number) {
  const user = await requireUser();
  await db.delete(schema.interests).where(and(eq(schema.interests.id, id), eq(schema.interests.userId, user.id)));
  revalidatePath("/", "layout");
}

export async function setPaperStatus(paperId: string, status: "new" | "read" | "skipped") {
  const user = await requireUser();
  const readAt = status === "read" ? new Date() : null;
  // Reading or skipping a paper takes it off your "To read" list and out of "In progress".
  const queue = status === "new" ? {} : { queuedAt: null, startedAt: null };
  await db
    .insert(schema.userPapers)
    .values({ userId: user.id, paperId, status, readAt })
    .onConflictDoUpdate({
      target: [schema.userPapers.userId, schema.userPapers.paperId],
      set: { status, readAt, ...queue, updatedAt: new Date() },
    });
  revalidatePath("/", "layout");
}

/** Add to / remove from your "To read" list. Adding also un-reads/un-skips it. */
export async function toggleQueue(paperId: string) {
  const user = await requireUser();
  const now = new Date();
  await db
    .insert(schema.userPapers)
    .values({ userId: user.id, paperId, queuedAt: now })
    .onConflictDoUpdate({
      target: [schema.userPapers.userId, schema.userPapers.paperId],
      set: {
        queuedAt: sql`case when ${schema.userPapers.queuedAt} is null then ${now.getTime() / 1000 | 0} else null end`,
        status: sql`case when ${schema.userPapers.queuedAt} is null then 'new' else ${schema.userPapers.status} end`,
        startedAt: sql`case when ${schema.userPapers.queuedAt} is null then null else ${schema.userPapers.startedAt} end`,
        updatedAt: now,
      },
    });
  revalidatePath("/", "layout");
}

/** Mark / unmark a paper "In progress". Marking it takes it off "To read" and un-reads/un-skips it. */
export async function toggleInProgress(paperId: string) {
  const user = await requireUser();
  const now = new Date();
  const wasOff = sql`${schema.userPapers.startedAt} is null`;
  await db
    .insert(schema.userPapers)
    .values({ userId: user.id, paperId, startedAt: now })
    .onConflictDoUpdate({
      target: [schema.userPapers.userId, schema.userPapers.paperId],
      set: {
        startedAt: sql`case when ${wasOff} then ${(now.getTime() / 1000) | 0} else null end`,
        queuedAt: sql`case when ${wasOff} then null else ${schema.userPapers.queuedAt} end`,
        status: sql`case when ${wasOff} then 'new' else ${schema.userPapers.status} end`,
        readAt: sql`case when ${wasOff} then null else ${schema.userPapers.readAt} end`,
        updatedAt: now,
      },
    });
  revalidatePath("/", "layout");
}

export async function toggleStar(paperId: string) {
  const user = await requireUser();
  await db
    .insert(schema.userPapers)
    .values({ userId: user.id, paperId, starred: true })
    .onConflictDoUpdate({
      target: [schema.userPapers.userId, schema.userPapers.paperId],
      set: { starred: not(schema.userPapers.starred), updatedAt: new Date() },
    });
  revalidatePath("/", "layout");
}

export async function toggleAuthorFlag(authorId: number) {
  const user = await requireUser();
  await db
    .insert(schema.userAuthors)
    .values({ userId: user.id, authorId, flagged: true })
    .onConflictDoUpdate({
      target: [schema.userAuthors.userId, schema.userAuthors.authorId],
      set: { flagged: not(schema.userAuthors.flagged), updatedAt: new Date() },
    });
  revalidatePath("/", "layout");
}

/** Your private note about an author (shown on their author page). */
export async function saveAuthorNote(authorId: number, note: string) {
  const user = await requireUser();
  const text = String(note ?? "").slice(0, 20_000);
  await db
    .insert(schema.userAuthors)
    .values({ userId: user.id, authorId, note: text })
    .onConflictDoUpdate({
      target: [schema.userAuthors.userId, schema.userAuthors.authorId],
      set: { note: text, updatedAt: new Date() },
    });
}
