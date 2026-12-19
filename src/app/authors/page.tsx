import { Suspense } from "react";
import Link from "next/link";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { toggleAuthorFlag } from "../actions";
import { AppearanceSync } from "../appearance";
import { MathText } from "../math-text";
import { ToggleButton } from "../toggle-button";
import { LoadingText } from "@/app/dots";

export const metadata = { title: "Saved authors · Winnow" };

export default function SavedAuthorsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-10">
      <header>
        <Link href="/" className="text-sm text-muted hover:text-fg">
          ← Feed
        </Link>
        <h1 className="mt-2 text-5xl">Saved authors</h1>
      </header>
      <Suspense fallback={<p className="text-sm text-muted"><LoadingText>Loading</LoadingText></p>}>
        <SavedAuthors />
      </Suspense>
    </main>
  );
}

async function SavedAuthors() {
  const user = await requireUser();
  const { authors, userAuthors, authorProfiles, paperAuthors, papers, userPapers } = schema;
  const [saved, settings] = await Promise.all([
    db
      .select({
        id: authors.id,
        name: authors.name,
        note: userAuthors.note,
        savedAt: userAuthors.updatedAt,
        institutions: authorProfiles.institutions,
      })
      .from(userAuthors)
      .innerJoin(authors, eq(authors.id, userAuthors.authorId))
      .leftJoin(authorProfiles, eq(authorProfiles.authorId, authors.id))
      .where(and(eq(userAuthors.userId, user.id), eq(userAuthors.flagged, true)))
      .orderBy(authors.name),
    getSettings(user.id),
  ]);

  const ids = saved.map((a) => a.id);
  const rows = ids.length
    ? await db
        .select({
          authorId: paperAuthors.authorId,
          paperId: papers.id,
          title: papers.title,
          publishedAt: papers.publishedAt,
          read: sql<boolean>`coalesce(${userPapers.status} = 'read', 0)`.mapWith(Boolean),
        })
        .from(paperAuthors)
        .innerJoin(papers, eq(papers.id, paperAuthors.paperId))
        .leftJoin(userPapers, and(eq(userPapers.paperId, papers.id), eq(userPapers.userId, user.id)))
        .where(inArray(paperAuthors.authorId, ids))
        .orderBy(desc(papers.publishedAt))
    : [];

  return (
    <>
      <AppearanceSync settings={settings} />
      {saved.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line p-8 text-center text-sm text-muted">
          No saved authors yet. Click an author&apos;s name on any paper and press <b>☆ Save author</b>.
        </p>
      ) : (
        <>
          <p className="font-mono text-[11px] text-muted">
            {saved.length} saved author{saved.length === 1 ? "" : "s"}
          </p>
          <ul className="space-y-3">
            {saved.map((a) => {
              const theirs = rows.filter((r) => r.authorId === a.id);
              const latest = theirs[0];
              const read = theirs.filter((r) => r.read).length;
              return (
                <li key={a.id} className="bubble flex items-start justify-between gap-4 rounded-3xl border bg-surface p-5">
                  <div className="min-w-0 space-y-1">
                    <Link href={`/authors/${a.id}`} className="text-[15px] font-bold text-amber-700 hover:underline dark:text-amber-400">
                      ★ {a.name}
                    </Link>
                    {a.institutions && a.institutions.length > 0 && (
                      <p className="text-xs text-fg-2">{a.institutions.slice(0, 2).join(" · ")}</p>
                    )}
                    <p className="font-mono text-[11px] text-muted">
                      {theirs.length} paper{theirs.length === 1 ? "" : "s"} in your library · {read} read by you
                    </p>
                    {latest && (
                      <p className="text-xs text-fg-2">
                        <span className="text-muted">Latest: </span>
                        <Link href={`/papers/${encodeURIComponent(latest.paperId)}`} className="hover:text-accent hover:underline">
                          <MathText text={latest.title} />
                        </Link>{" "}
                        <span className="text-faint">
                          {latest.publishedAt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                        </span>
                      </p>
                    )}
                    {a.note?.trim() && <p className="whitespace-pre-wrap break-words text-xs italic text-muted">“{a.note.trim()}”</p>}
                  </div>
                  <ToggleButton
                    on
                    action={toggleAuthorFlag.bind(null, a.id)}
                    className="shrink-0 rounded-md border border-line px-2 py-1 text-xs text-muted hover:bg-chip hover:text-fg"
                    onTitle="Remove from saved authors"
                    offTitle="Save again"
                    onContent="Unsave"
                    offContent="Save"
                  />
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
