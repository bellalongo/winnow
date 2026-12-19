import Link from "next/link";
import { BackLink } from "../../back-link";
import { Suspense } from "react";
import { StarIcon } from "../../icons";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { setPaperStatus, toggleInProgress, toggleQueue, toggleStar } from "../../actions";
import { AppearanceSync } from "../../appearance";
import { Reader, type AuthorConnection } from "./reader";
import { STATUS } from "../../status";
import { MathText, plainTitle } from "../../math-text";
import { ToggleButton } from "../../toggle-button";
import { LoadingText } from "@/app/dots";

export default function PaperPage(props: PageProps<"/papers/[id]">) {
  return (
    <main className="flex h-screen flex-col">
      <Suspense fallback={<p className="p-8 text-sm text-muted"><LoadingText>Loading paper</LoadingText></p>}>
        <PaperReader {...props} />
      </Suspense>
    </main>
  );
}

async function PaperReader({ params, searchParams }: PageProps<"/papers/[id]">) {
  const user = await requireUser();
  const id = decodeURIComponent((await params).id);
  const a = Number((await searchParams).a);

  const [paper] = await db.select().from(schema.papers).where(eq(schema.papers.id, id));
  if (!paper) notFound();

  const mine = and(eq(schema.annotations.userId, user.id), eq(schema.annotations.paperId, id));
  const [authorRows, annotationRows, [note], [state], settings, termRows, [position]] = await Promise.all([
    db
      .select({
        id: schema.authors.id,
        name: schema.authors.name,
        flagged: sql<boolean>`coalesce(${schema.userAuthors.flagged}, 0)`.mapWith(Boolean),
      })
      .from(schema.paperAuthors)
      .innerJoin(schema.authors, eq(schema.authors.id, schema.paperAuthors.authorId))
      .leftJoin(
        schema.userAuthors,
        and(eq(schema.userAuthors.authorId, schema.authors.id), eq(schema.userAuthors.userId, user.id)),
      )
      .where(eq(schema.paperAuthors.paperId, id))
      .orderBy(asc(schema.paperAuthors.position)),
    db.select().from(schema.annotations).where(mine),
    db
      .select({ body: schema.notes.body })
      .from(schema.notes)
      .where(and(eq(schema.notes.userId, user.id), eq(schema.notes.paperId, id)))
      .limit(1),
    db
      .select()
      .from(schema.userPapers)
      .where(and(eq(schema.userPapers.userId, user.id), eq(schema.userPapers.paperId, id))),
    getSettings(user.id),
    db
      .select()
      .from(schema.savedTerms)
      .where(and(eq(schema.savedTerms.userId, user.id), eq(schema.savedTerms.paperId, id)))
      .orderBy(desc(schema.savedTerms.createdAt)),
    db
      .select()
      .from(schema.readingPositions)
      .where(and(eq(schema.readingPositions.userId, user.id), eq(schema.readingPositions.paperId, id))),
  ]);
  const authors = await authorConnections(user.id, id, authorRows);

  const isRead = state?.status === "read";
  // The first six authors, plus any author you've saved who comes later in the list.
  const shownAuthors = authorRows.filter((r, i) => i < 6 || r.flagged);
  const hiddenCount = authorRows.length - shownAuthors.length;
  const queued = state?.queuedAt != null;
  const inProgress = state?.startedAt != null;

  return (
    <>
      <AppearanceSync settings={settings} />
      <header className="flex flex-wrap items-start gap-x-4 gap-y-2 border-b border-line bg-surface px-3 py-3 sm:flex-nowrap sm:px-5">
        <BackLink className="mt-0.5 whitespace-nowrap text-sm text-muted hover:text-fg">← Feed</BackLink>
        <div className="order-last w-full min-w-0 sm:order-none sm:w-auto sm:flex-1">
          <h1 className="break-words font-sans text-base font-bold leading-snug" title={plainTitle(paper.title)}>
            <MathText text={paper.title} />
          </h1>
          <p className="break-words text-xs leading-relaxed text-muted">
            {shownAuthors.map((a, i) => (
              <span key={a.id}>
                {i > 0 && ", "}
                <Link
                  href={`/authors/${a.id}`}
                  title={a.flagged ? "Saved author. Click for their author page." : "Their author page"}
                  className={`hover:text-accent hover:underline ${a.flagged ? "font-semibold text-amber-700 dark:text-amber-400" : ""}`}
                >
                  {a.flagged && "★ "}
                  {a.name}
                </Link>
              </span>
            ))}
            {hiddenCount > 0 && ` +${hiddenCount} more`} · {paper.id} · {paper.primaryCategory}
          </p>
        </div>
        {/* arXiv and the star in the corner; your reading status underneath. */}
        <div className="ml-auto flex shrink-0 flex-col items-end gap-1.5 whitespace-nowrap text-xs sm:ml-0">
          <div className="flex items-center gap-2">
            <a href={paper.absUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">
              arXiv
            </a>
            <ToggleButton
              on={!!state?.starred}
              action={toggleStar.bind(null, paper.id)}
              className="-my-1 flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-full transition hover:scale-110 hover:bg-chip"
              onClass="text-amber-500"
              offClass="text-faint hover:text-amber-400"
              onLabel="Unstar"
              offLabel="Star"
              onTitle="Unstar"
              offTitle="Star"
              onContent={<StarIcon className="h-5 w-5" filled />}
              offContent={<StarIcon className="h-5 w-5" />}
            />
          </div>
          <div className="flex items-center gap-1.5">
            <ToggleButton
              on={!!queued}
              action={toggleQueue.bind(null, paper.id)}
              className="rounded-md px-2.5 py-1 font-medium"
              onClass={STATUS.queuedOn}
              offClass={STATUS.queuedOff}
              onContent="✓ To read"
              offContent="+ To read"
            />
            <ToggleButton
              on={inProgress}
              action={toggleInProgress.bind(null, paper.id)}
              className="rounded-md px-2.5 py-1 font-medium"
              onClass={STATUS.progressOn}
              offClass={STATUS.progressOff}
              onTitle="You're reading this. Click to take it off In progress"
              offTitle="Mark as In progress (you've started reading it)"
              onContent="◐ In progress"
              offContent="In progress"
            />
            <ToggleButton
              on={isRead}
              action={setPaperStatus.bind(null, paper.id, isRead ? "new" : "read")}
              className="rounded-md px-2.5 py-1 font-medium"
              onClass={STATUS.readOn}
              offClass={STATUS.off}
              onContent="✓ Read"
              offContent="Mark read"
            />
          </div>
        </div>
      </header>

      <Reader
        paperId={paper.id}
        pdfUrl={`/api/papers/${encodeURIComponent(paper.id)}/pdf`}
        initialAnnotations={annotationRows}
        initialNote={note?.body ?? ""}
        initialActiveId={Number.isInteger(a) && annotationRows.some((r) => r.id === a) ? a : null}
        palette={settings.palette}
        authors={authors}
        initialTerms={termRows}
        initialPosition={position ? { page: position.page, offset: position.offset } : null}
      />
    </>
  );
}

/** For each author: their other papers that you've read, starred, queued, annotated, or noted. */
async function authorConnections(
  userId: string,
  paperId: string,
  authorRows: { id: number; name: string; flagged: boolean }[],
): Promise<AuthorConnection[]> {
  if (authorRows.length === 0) return [];
  const { paperAuthors, papers, userPapers, annotations, notes } = schema;
  const annotationCount = sql<number>`(select count(*) from ${annotations} where ${annotations.userId} = ${userId} and ${annotations.paperId} = ${papers.id})`;
  const hasNote = sql<number>`exists(select 1 from ${notes} where ${notes.userId} = ${userId} and ${notes.paperId} = ${papers.id} and trim(${notes.body}) != '')`;
  const rows = await db
    .select({
      authorId: paperAuthors.authorId,
      id: papers.id,
      title: papers.title,
      publishedAt: papers.publishedAt,
      status: userPapers.status,
      starred: userPapers.starred,
      queuedAt: userPapers.queuedAt,
      startedAt: userPapers.startedAt,
      annotations: annotationCount,
      hasNote,
    })
    .from(paperAuthors)
    .innerJoin(papers, eq(papers.id, paperAuthors.paperId))
    .leftJoin(userPapers, and(eq(userPapers.paperId, papers.id), eq(userPapers.userId, userId)))
    .where(
      and(
        inArray(
          paperAuthors.authorId,
          authorRows.map((a) => a.id),
        ),
        ne(papers.id, paperId),
      ),
    );

  const byAuthor = new Map<number, AuthorConnection["papers"]>();
  for (const r of rows) {
    const p = {
      id: r.id,
      title: r.title,
      publishedAt: r.publishedAt,
      read: r.status === "read",
      starred: !!r.starred,
      queued: r.queuedAt != null,
      inProgress: r.startedAt != null,
      annotations: Number(r.annotations),
      hasNote: !!r.hasNote,
    };
    if (!(p.read || p.starred || p.queued || p.inProgress || p.annotations || p.hasNote)) continue;
    byAuthor.set(r.authorId, [...(byAuthor.get(r.authorId) ?? []), p]);
  }
  return authorRows.map((a) => ({
    ...a,
    papers: (byAuthor.get(a.id) ?? []).sort((x, y) => y.publishedAt.getTime() - x.publishedAt.getTime()),
  }));
}
