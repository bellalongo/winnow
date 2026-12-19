import { Suspense } from "react";
import Link from "next/link";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { getLocalDigests } from "@/lib/digests";
import { getCachedInsights } from "@/lib/insights";
import { getInterests } from "@/lib/feed";
import { plainText } from "@/lib/local-digest";
import { hl } from "@/lib/palettes";
import { keywordRegex } from "@/lib/relevance";
import { requireUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { AppearanceSync } from "../appearance";
import { Highlight } from "../highlight";
import { CommentIcon, StickyIcon } from "../icons";
import { MathText } from "../math-text";
import { BADGE_TONES, type BadgeTone } from "../status";
import { AddPaper } from "./add-paper";
import { ExpandableNote } from "../expandable-note";
import { PaperInsights } from "../paper-insights";
import { LoadingText } from "@/app/dots";
import Form from "next/form";

export const metadata = { title: "My papers · Winnow" };

const SORTS = {
  recent: "Recent activity",
  title: "Title (A–Z)",
  published: "Newest paper",
  count: "Most annotations",
} as const;
type Sort = keyof typeof SORTS;

const FILTERS = {
  all: "All",
  annotated: "Annotated",
  queue: "To read",
  progress: "In progress",
  read: "Read",
  starred: "Starred",
} as const;
type Filter = keyof typeof FILTERS;

export default function MyPapersPage(props: PageProps<"/papers">) {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-10">
      <header>
        <Link href="/" className="text-sm text-muted hover:text-fg">
          ← Feed
        </Link>
        <h1 className="mt-2 text-5xl">My papers</h1>
      </header>
      <AddPaper />
      <Suspense fallback={<p className="text-sm text-muted"><LoadingText>Loading</LoadingText></p>}>
        <MyPapers {...props} />
      </Suspense>
    </main>
  );
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

async function MyPapers({ searchParams }: PageProps<"/papers">) {
  const params = await searchParams;
  const sort: Sort = one(params.sort) in SORTS ? (one(params.sort) as Sort) : "recent";
  const filter: Filter = one(params.filter) in FILTERS ? (one(params.filter) as Filter) : "all";
  const q = one(params.q).trim().slice(0, 100);
  /** Show every paper's highlights and notes, not just the paper list. */
  const expand = one(params.expand) === "1";
  const user = await requireUser();

  const [states, annotations, notes, settings, { keywords: interests }] = await Promise.all([
    db.select().from(schema.userPapers).where(eq(schema.userPapers.userId, user.id)),
    db.select().from(schema.annotations).where(eq(schema.annotations.userId, user.id)),
    db.select().from(schema.notes).where(eq(schema.notes.userId, user.id)),
    getSettings(user.id),
    getInterests(user.id),
  ]);

  const stateByPaper = new Map(
    states.filter((s) => s.status === "read" || s.starred || s.queuedAt || s.startedAt || s.addedAt).map((s) => [s.paperId, s]),
  );
  const noteByPaper = new Map(notes.filter((n) => n.body.trim()).map((n) => [n.paperId, n]));
  const annsByPaper = new Map<string, typeof annotations>();
  for (const a of annotations) annsByPaper.set(a.paperId, [...(annsByPaper.get(a.paperId) ?? []), a]);
  // Within a paper: reading order (page, then position on the page).
  for (const list of annsByPaper.values())
    list.sort((a, b) => a.page - b.page || (a.rects[0]?.y ?? 0) - (b.rects[0]?.y ?? 0));

  const ids = [...new Set([...stateByPaper.keys(), ...annsByPaper.keys(), ...noteByPaper.keys()])];
  if (ids.length === 0) {
    return (
      <>
        <AppearanceSync settings={settings} />
        <p className="rounded-3xl border border-dashed border-line p-8 text-center text-sm text-muted">
          Nothing yet. Read, star, or add papers to To read from your feed, or open one and highlight it.
        </p>
      </>
    );
  }

  const [rows, authorRows] = await Promise.all([
    db.select().from(schema.papers).where(inArray(schema.papers.id, ids)),
    db
      .select({
        paperId: schema.paperAuthors.paperId,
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
      .where(inArray(schema.paperAuthors.paperId, ids))
      .orderBy(asc(schema.paperAuthors.position)),
  ]);
  const [digests, insights] = await Promise.all([getLocalDigests(rows), getCachedInsights(ids)]);
  const authorsByPaper = new Map<string, typeof authorRows>();
  for (const a of authorRows) authorsByPaper.set(a.paperId, [...(authorsByPaper.get(a.paperId) ?? []), a]);

  const all = rows.map((p) => {
    const state = stateByPaper.get(p.id);
    const items = annsByPaper.get(p.id) ?? [];
    const note = noteByPaper.get(p.id);
    const text = `${plainText(p.title)}\n${plainText(p.abstract)}`;
    return {
      paper: p,
      items,
      note,
      read: state?.status === "read",
      starred: !!state?.starred,
      queued: !!state?.queuedAt,
      inProgress: !!state?.startedAt,
      annotated: items.length > 0 || !!note,
      /** Your interest keywords this paper mentions. */
      yours: interests.filter((k) => keywordRegex(k).test(text)),
      terms: digests.get(p.id)?.keywords ?? [],
      touched: Math.max(
        state?.updatedAt.getTime() ?? 0,
        note?.updatedAt.getTime() ?? 0,
        ...items.map((a) => a.updatedAt.getTime()),
      ),
      /** First six authors, plus any saved author further down the list. */
      authors: (authorsByPaper.get(p.id) ?? []).filter((a, i) => i < 6 || a.flagged),
      authorCount: authorsByPaper.get(p.id)?.length ?? 0,
      searchable: [
        text,
        ...(authorsByPaper.get(p.id) ?? []).map((a) => a.name),
        ...items.map((a) => `${a.quote ?? ""} ${a.comment ?? ""}`),
        note?.body ?? "",
        ...(digests.get(p.id)?.keywords ?? []),
      ].join("\n"),
    };
  });
  type Entry = (typeof all)[number];

  // Keywords relevant to you across your papers: your own keywords, and key terms that keep coming up.
  const yourCounts = interests
    .map((k) => ({
      term: k,
      count: all.filter((e) => e.yours.includes(k)).length,
    }))
    .sort((a, b) => b.count - a.count || a.term.localeCompare(b.term));
  const termCounts = new Map<string, number>();
  for (const e of all) for (const t of e.terms) termCounts.set(t, (termCounts.get(t) ?? 0) + 1);
  const yoursLower = new Set(interests.map((k) => k.toLowerCase()));
  const recurring = [...termCounts]
    .filter(([t, n]) => !yoursLower.has(t.toLowerCase()) && (n > 1 || all.length < 8))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8);

  const matchesFilter: Record<Filter, (e: Entry) => boolean> = {
    all: () => true,
    annotated: (e) => e.annotated,
    queue: (e) => e.queued,
    progress: (e) => e.inProgress,
    read: (e) => e.read,
    starred: (e) => e.starred,
  };
  const re = q ? keywordRegex(q) : null;
  const shown = all.filter((e) => matchesFilter[filter](e) && (!re || re.test(e.searchable)));
  const compare: Record<Sort, (a: Entry, b: Entry) => number> = {
    recent: (a, b) => b.touched - a.touched,
    title: (a, b) => plainText(a.paper.title).localeCompare(plainText(b.paper.title)),
    published: (a, b) => b.paper.publishedAt.getTime() - a.paper.publishedAt.getTime(),
    count: (a, b) => b.items.length - a.items.length || b.touched - a.touched,
  };
  shown.sort(compare[sort]);

  const href = (change: { sort?: Sort; filter?: Filter; q?: string; expand?: boolean }) => {
    const next = { sort, filter, q, expand, ...change };
    const sp = new URLSearchParams({
      ...(next.q && { q: next.q }),
      ...(next.expand && { expand: "1" }),
      ...(next.filter !== "all" && { filter: next.filter }),
      ...(next.sort !== "recent" && { sort: next.sort }),
    });
    return `/papers${sp.size ? `?${sp}` : ""}`;
  };
  const isQ = (t: string) => t.toLowerCase() === q.toLowerCase();
  const highlightTerms = [...(q ? [q] : [])];

  return (
    <div className="space-y-6">
      <AppearanceSync settings={settings} />

      <section className="bubble space-y-4 rounded-3xl border bg-surface p-5">
        <Form action="/papers" className="flex gap-2">
          {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
          {sort !== "recent" && <input type="hidden" name="sort" value={sort} />}
          {expand && <input type="hidden" name="expand" value="1" />}
          <input
            name="q"
            defaultValue={q}
            placeholder="Search your papers, highlights, comments, and notes…"
            className="flex-1 rounded-md border border-line bg-surface px-4 py-1.5"
          />
          <button className="btn-primary rounded-md px-4 py-1.5 font-bold">Search</button>
          {q && (
            <Link href={href({ q: "" })} className="self-center text-xs text-muted hover:text-fg">
              Clear
            </Link>
          )}
        </Form>

        <div className="space-y-2">
          <p className="font-mono text-[11px] font-bold text-accent">Your keywords</p>
          {yourCounts.length === 0 ? (
            <p className="text-xs text-faint">
              None yet. Add keywords under{" "}
              <Link href="/" className="underline">
                Your interests
              </Link>{" "}
              on the feed.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1">
              {yourCounts.map(({ term, count }) => (
                <TermChip
                  key={term}
                  term={term}
                  count={count}
                  href={href({ q: isQ(term) ? "" : term })}
                  active={isQ(term)}
                  mine
                />
              ))}
            </div>
          )}
          {recurring.length > 0 && (
            <>
              <p className="pt-1 font-mono text-[11px] font-bold text-accent">Recurring in your papers</p>
              <div className="flex flex-wrap gap-1">
                {recurring.map(([term, count]) => (
                  <TermChip
                    key={term}
                    term={term}
                    count={count}
                    href={href({ q: isQ(term) ? "" : term })}
                    active={isQ(term)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <nav className="flex w-fit flex-wrap gap-1 rounded-md bg-chip p-1 font-mono text-xs" aria-label="Filter">
          {(Object.keys(FILTERS) as Filter[]).map((f) => (
            <Link
              key={f}
              href={href({ filter: f })}
              className={`rounded-md px-3 py-1 transition ${
                f === filter
                  ? "bg-surface font-medium text-fg shadow-sm"
                  : "text-muted hover:bg-surface/60 hover:text-fg"
              }`}
            >
              {FILTERS[f]} <span className="text-faint">{all.filter(matchesFilter[f]).length}</span>
            </Link>
          ))}
        </nav>
        <nav className="flex flex-wrap items-center gap-1 text-xs" aria-label="Sort">
          <span className="mr-1 text-muted">Sort</span>
          {(Object.keys(SORTS) as Sort[]).map((s) => (
            <Link
              key={s}
              href={href({ sort: s })}
              className={`rounded-md px-2.5 py-1 ${s === sort ? "btn-primary" : "bg-chip text-fg-2 hover:bg-line"}`}
            >
              {SORTS[s]}
            </Link>
          ))}
        </nav>
      </div>

      <p className="font-mono text-[11px] text-muted">
        {shown.length} paper{shown.length === 1 ? "" : "s"}
        {q && <> matching “{q}”</>} · {shown.reduce((n, e) => n + e.items.length, 0)} annotations ·{" "}
        <Link href={href({ expand: !expand })} className="text-accent hover:underline">
          {expand ? "Collapse all" : "Expand all"}
        </Link>
      </p>

      {shown.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line p-8 text-center text-sm text-muted">
          {q ? `None of your papers mention “${q}”.` : "No papers here yet."}
        </p>
      ) : (
        <ul className="space-y-4">
          {shown.map((e) => {
            const p = e.paper;
            const highlights = e.items.filter((i) => i.kind === "highlight");
            const stickies = e.items.length - highlights.length;
            const comments = highlights.filter((i) => i.comment).length;
            const otherTerms = e.terms.filter((t) => !e.yours.some((k) => k.toLowerCase() === t.toLowerCase()));
            return (
              <li key={p.id} className="bubble space-y-2 rounded-3xl border bg-surface p-5">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {e.read && <Badge tone="read">Read</Badge>}
                  {e.queued && <Badge tone="queued">To read</Badge>}
                  {e.inProgress && <Badge tone="progress">In progress</Badge>}
                  {e.starred && <Badge>★ Starred</Badge>}
                  <span className="text-faint">
                    {p.id} ·{" "}
                    {p.publishedAt.toLocaleDateString(undefined, {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                </div>
                <Link
                  href={`/papers/${encodeURIComponent(p.id)}`}
                  className="block text-[15px] font-bold leading-snug hover:underline"
                >
                  <MathText text={p.title} renderText={(s) => <Highlight text={s} keywords={highlightTerms} />} />
                </Link>
                {e.authors.length > 0 && (
                  <p className="text-sm leading-relaxed text-muted">
                    {e.authors.map((a, i) => (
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
                    {e.authorCount > e.authors.length && (
                      <span className="text-faint"> +{e.authorCount - e.authors.length} more</span>
                    )}
                  </p>
                )}

                {(e.yours.length > 0 || otherTerms.length > 0) && (
                  <div className="flex flex-wrap items-center gap-1">
                    {e.yours.map((k) => (
                      <TermChip key={k} term={k} href={href({ q: k })} active={isQ(k)} mine small />
                    ))}
                    {otherTerms.map((t) => (
                      <TermChip key={t} term={t} href={href({ q: t })} active={isQ(t)} small />
                    ))}
                  </div>
                )}

                {/* First, most-cited, and last figure; loaded as the paper scrolls into view. */}
                <PaperInsights
                  paperId={p.id}
                  initial={insights.get(p.id) ?? null}
                  local={digests.get(p.id)!}
                  auto
                  figuresOnly
                />

                {e.note && (
                  // Opened in full when you're searching or chose "Expand all"; the key resets it then.
                  <ExpandableNote key={`${expand}-${q}`} defaultOpen={expand || !!q} className="rounded-lg">
                    <Highlight text={e.note.body} keywords={highlightTerms} />
                  </ExpandableNote>
                )}

                {e.items.length > 0 && (
                  // Collapsed unless you're searching (so matches show) or chose "Expand all".
                  // The key makes the toggle reset when that choice changes.
                  <details key={`${expand}-${q}`} open={expand || !!q} className="group">
                    <summary className="cursor-pointer list-none text-xs text-muted hover:text-fg [&::-webkit-details-marker]:hidden">
                      <span className="inline-block w-3 transition-transform group-open:rotate-90">▸</span>
                      {highlights.length > 0 && `${highlights.length} highlight${highlights.length === 1 ? "" : "s"}`}
                      {comments > 0 && ` · ${comments} comment${comments === 1 ? "" : "s"}`}
                      {stickies > 0 &&
                        `${highlights.length > 0 ? " · " : ""}${stickies} sticky note${stickies === 1 ? "" : "s"}`}
                    </summary>
                    <div className="pt-2">
                      <ul className="space-y-2">
                        {e.items.map((a) => (
                          <li key={a.id} className="border-l-4 pl-3 text-sm" style={{ borderLeftColor: hl(a.color) }}>
                            <Link
                              href={`/papers/${encodeURIComponent(p.id)}?a=${a.id}`}
                              className="block hover:opacity-80"
                            >
                              {a.kind === "sticky" ? (
                                <span className="flex items-center gap-1.5 text-xs text-muted">
                                  <StickyIcon className="h-3.5 w-3.5" fill={hl(a.color)} /> Sticky note
                                </span>
                              ) : (
                                <span className="italic text-fg-2">
                                  “
                                  <Highlight text={a.quote ?? ""} keywords={highlightTerms} />”
                                </span>
                              )}
                              <span className="ml-2 text-xs text-faint">p. {a.page}</span>
                            </Link>
                            {a.comment && (
                              <p className="mt-1 flex gap-1.5 whitespace-pre-wrap text-fg">
                                {a.kind === "highlight" && (
                                  <CommentIcon className="mt-0.5 h-4 w-4 shrink-0 text-muted" fill={hl(a.color, 0.6)} />
                                )}
                                <span>
                                  <Highlight text={a.comment} keywords={highlightTerms} />
                                </span>
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function TermChip({
  term,
  count,
  href,
  active,
  mine = false,
  small = false,
}: {
  term: string;
  count?: number;
  href: string;
  active: boolean;
  /** One of your own keywords. */
  mine?: boolean;
  small?: boolean;
}) {
  const tone = active
    ? "btn-primary"
    : mine
      ? "bg-accent-soft font-bold text-accent ring-1 ring-accent-solid/40 hover:ring-accent-solid"
      : "bg-chip text-fg-2 ring-1 ring-line hover:bg-accent-soft hover:text-accent";
  return (
    <Link
      href={href}
      title={active ? "Clear this filter" : `Your papers about “${term}”`}
      className={`rounded-md ${small ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs"} ${tone} ${count === 0 ? "opacity-50" : ""}`}
    >
      {mine && "★ "}
      {term}
      {count !== undefined && <span className={active ? "" : "text-faint"}> {count}</span>}
    </Link>
  );
}

function Badge({ children, tone = "default" }: { children: React.ReactNode; tone?: BadgeTone }) {
  return <span className={`rounded-md px-2 py-0.5 font-medium ${BADGE_TONES[tone]}`}>{children}</span>;
}
