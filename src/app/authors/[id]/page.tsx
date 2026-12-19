import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { fetchAuthorRecent } from "@/lib/arxiv";
import { getLocalDigests } from "@/lib/digests";
import { getAuthorProfile } from "@/lib/openalex";
import { hl } from "@/lib/palettes";
import { requireUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { toggleAuthorFlag } from "../../actions";
import { AppearanceSync } from "../../appearance";
import { AuthorNote } from "./author-note";
import { ExpandableNote } from "../../expandable-note";
import { BADGE_TONES, type BadgeTone } from "../../status";
import { MathText } from "../../math-text";
import { termHref, type TermKind } from "@/lib/terms";
import { ToggleButton } from "../../toggle-button";
import { LoadingText } from "@/app/dots";

export default function AuthorPage(props: PageProps<"/authors/[id]">) {
  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-5 py-10">
      <Link href="/" className="text-sm text-muted hover:text-fg">
        ← Feed
      </Link>
      <Suspense fallback={<p className="text-sm text-muted"><LoadingText>Loading author</LoadingText></p>}>
        <Author {...props} />
      </Suspense>
    </main>
  );
}

type LibraryPaper = {
  id: string;
  title: string;
  abstract: string;
  publishedAt: Date;
  position: number;
  authorCount: number;
  read: boolean;
  starred: boolean;
  queued: boolean;
  inProgress: boolean;
  annotations: schema.Annotation[];
  note: string | null;
};

async function Author({ params }: PageProps<"/authors/[id]">) {
  const user = await requireUser();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [author] = await db.select().from(schema.authors).where(eq(schema.authors.id, id));
  if (!author) notFound();

  const { paperAuthors, papers, userPapers, userAuthors, annotations, notes } = schema;
  const [[mine], rows, settings] = await Promise.all([
    db.select().from(userAuthors).where(and(eq(userAuthors.userId, user.id), eq(userAuthors.authorId, id))),
    db
      .select({
        paper: papers,
        position: paperAuthors.position,
        authorCount: sql<number>`(select count(*) from ${paperAuthors} pa2 where pa2.paper_id = ${papers.id})`,
        status: userPapers.status,
        starred: userPapers.starred,
        queuedAt: userPapers.queuedAt,
        startedAt: userPapers.startedAt,
      })
      .from(paperAuthors)
      .innerJoin(papers, eq(papers.id, paperAuthors.paperId))
      .leftJoin(userPapers, and(eq(userPapers.paperId, papers.id), eq(userPapers.userId, user.id)))
      .where(eq(paperAuthors.authorId, id))
      .orderBy(desc(papers.publishedAt)),
    getSettings(user.id),
  ]);

  const ids = rows.map((r) => r.paper.id);
  const [anns, noteRows] = ids.length
    ? await Promise.all([
        db.select().from(annotations).where(and(eq(annotations.userId, user.id), inArray(annotations.paperId, ids))),
        db.select().from(notes).where(and(eq(notes.userId, user.id), inArray(notes.paperId, ids))),
      ])
    : [[], []];

  const library: LibraryPaper[] = rows.map((r) => ({
    id: r.paper.id,
    title: r.paper.title,
    abstract: r.paper.abstract,
    publishedAt: r.paper.publishedAt,
    position: r.position,
    authorCount: Number(r.authorCount),
    read: r.status === "read",
    starred: !!r.starred,
    queued: r.queuedAt != null,
    inProgress: r.startedAt != null,
    annotations: anns
      .filter((a) => a.paperId === r.paper.id)
      .sort((a, b) => a.page - b.page || (a.rects[0]?.y ?? 0) - (b.rects[0]?.y ?? 0)),
    note: noteRows.find((n) => n.paperId === r.paper.id && n.body.trim())?.body ?? null,
  }));
  const withYourWork = library.filter((p) => p.annotations.length || p.note);
  const firstAuthor = library.filter((p) => p.position === 0);
  const coAuthor = library.filter((p) => p.position > 0);

  // Recurring themes across their papers we have, from the free digest's key terms.
  const digests = await getLocalDigests(library);
  const themeCounts = new Map<string, number>();
  for (const d of digests.values()) for (const k of d.keywords) themeCounts.set(k, (themeCounts.get(k) ?? 0) + 1);
  const methodCounts = new Map<string, number>();
  const methodKind = new Map<string, TermKind>();
  for (const d of digests.values()) {
    for (const [kind, list] of [["method", d.methods.approach], ["data", d.methods.data], ["software", d.methods.software]] as const) {
      for (const m of list) {
        methodCounts.set(m, (methodCounts.get(m) ?? 0) + 1);
        methodKind.set(m, kind);
      }
    }
  }
  const top = (m: Map<string, number>, n: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);

  return (
    <div className="space-y-6">
      <AppearanceSync settings={settings} />
      <header className="space-y-3 rounded-xl border border-line bg-surface p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className={`text-5xl ${mine?.flagged ? "text-amber-700 dark:text-amber-400" : ""}`}>
              {mine?.flagged && "★ "}
              {author.name}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {library.length} paper{library.length === 1 ? "" : "s"} in your library · {firstAuthor.length} as first author ·{" "}
              {library.filter((p) => p.read).length} read by you
            </p>
          </div>
          <ToggleButton
            on={!!mine?.flagged}
            action={toggleAuthorFlag.bind(null, id)}
            className="rounded-md px-3 py-1.5 text-sm font-medium"
            onClass="bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200"
            offClass="border border-line hover:bg-chip"
            onTitle="Saved authors are starred everywhere, boost a paper's relevance, and are listed under Authors"
            offTitle="Saved authors are starred everywhere, boost a paper's relevance, and are listed under Authors"
            onContent="★ Saved"
            offContent="☆ Save author"
          />
        </div>

        <Suspense fallback={<p className="text-sm text-faint"><LoadingText>Looking up institution and research areas</LoadingText></p>}>
          <Profile author={author} />
        </Suspense>

        {(themeCounts.size > 0 || methodCounts.size > 0) && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {themeCounts.size > 0 && (
              <>
                <dt className="text-muted">Themes in their papers</dt>
                <dd className="flex flex-wrap gap-1">
                  {top(themeCounts, 8).map((t) => (
                    <Link
                      key={t}
                      href={termHref(t)}
                      className="rounded-md bg-chip px-2.5 py-0.5 text-xs ring-1 ring-line hover:bg-accent-soft hover:text-accent"
                    >
                      {t}
                    </Link>
                  ))}
                </dd>
              </>
            )}
            {methodCounts.size > 0 && (
              <>
                <dt className="text-muted">Methods, data &amp; software</dt>
                <dd className="text-fg-2">
                  {top(methodCounts, 6).map((m, i) => (
                    <span key={m}>
                      {i > 0 && <span className="text-faint"> · </span>}
                      <Link href={termHref(m, methodKind.get(m))} className="hover:text-accent hover:underline">
                        {m}
                      </Link>
                    </span>
                  ))}
                </dd>
              </>
            )}
          </dl>
        )}

        <AuthorNote authorId={id} initial={mine?.note ?? ""} />
      </header>

      {withYourWork.length > 0 && (
        <Section title="Your annotations & notes on their papers" count={withYourWork.length}>
          {withYourWork.map((p) => (
            <li key={p.id} className="rounded-xl border border-line bg-surface p-4">
              <PaperLine paper={p} />
              {p.note && <ExpandableNote>{p.note}</ExpandableNote>}
              {p.annotations.length > 0 && (
                <ul className="mt-2 space-y-1.5">
                  {p.annotations.slice(0, 6).map((a) => (
                    <li key={a.id} className="border-l-4 pl-2 text-sm" style={{ borderLeftColor: hl(a.color) }}>
                      <Link href={`/papers/${encodeURIComponent(p.id)}?a=${a.id}`} className="hover:opacity-80">
                        {a.kind === "sticky" ? <span className="text-muted">Sticky note</span> : <span className="italic text-fg-2">“{a.quote}”</span>}
                        <span className="ml-2 text-xs text-faint">p. {a.page}</span>
                      </Link>
                      {a.comment && <p className="whitespace-pre-wrap text-fg">{a.comment}</p>}
                    </li>
                  ))}
                  {p.annotations.length > 6 && (
                    <li className="text-xs text-muted">
                      <Link href={`/papers/${encodeURIComponent(p.id)}`} className="hover:underline">
                        +{p.annotations.length - 6} more in the reader
                      </Link>
                    </li>
                  )}
                </ul>
              )}
            </li>
          ))}
        </Section>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Section title="First-author papers" count={firstAuthor.length} empty="None in your library yet.">
          {firstAuthor.map((p) => (
            <li key={p.id}>
              <PaperLine paper={p} />
            </li>
          ))}
        </Section>
        <Section title="Co-authored papers" count={coAuthor.length} empty="None in your library yet.">
          {coAuthor.map((p) => (
            <li key={p.id}>
              <PaperLine paper={p} />
            </li>
          ))}
        </Section>
      </div>

      <Suspense fallback={<p className="text-sm text-faint"><LoadingText>Loading their latest papers from arXiv</LoadingText></p>}>
        <RecentOnArxiv name={author.name} known={new Set(ids)} />
      </Suspense>
    </div>
  );
}

async function Profile({ author }: { author: { id: number; name: string } }) {
  const profile = await getAuthorProfile(author).catch(() => null);
  if (!profile) return <p className="text-sm text-faint">Couldn&apos;t reach OpenAlex for institution and research areas right now.</p>;
  if (!profile.externalId) return <p className="text-sm text-faint">No public profile found on OpenAlex for this name.</p>;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      <dt className="text-muted">Institution</dt>
      <dd>{profile.institutions.length ? profile.institutions.slice(0, 2).join(" · ") : <span className="text-faint">Unknown</span>}</dd>
      <dt className="text-muted">Research areas</dt>
      <dd className="text-fg-2">{profile.topics.length ? profile.topics.slice(0, 4).join(" · ") : <span className="text-faint">Unknown</span>}</dd>
      <dt className="text-muted">Profile</dt>
      <dd className="text-xs text-muted">
        {profile.worksCount != null && `${profile.worksCount.toLocaleString()} works`}
        {profile.citedBy != null && ` · ${profile.citedBy.toLocaleString()} citations`}
        {profile.hIndex != null && ` · h-index ${profile.hIndex}`} ·{" "}
        <a href={profile.url ?? "#"} target="_blank" rel="noreferrer" className="text-accent hover:underline">
          OpenAlex ↗
        </a>
        {profile.confidence === "possible" && (
          <span className="ml-1 text-amber-700 dark:text-amber-400" title={`Matched by name to “${profile.displayName}”; may be a different person.`}>
            (name match, may be a different person)
          </span>
        )}
      </dd>
    </dl>
  );
}

async function RecentOnArxiv({ name, known }: { name: string; known: Set<string> }) {
  let recent;
  try {
    recent = await fetchAuthorRecent(name);
  } catch (e) {
    return (
      <Section title="Latest on arXiv" count={0}>
        <li className="text-sm text-muted">{e instanceof Error ? e.message : "Couldn't reach arXiv."}</li>
      </Section>
    );
  }
  return (
    <Section
      title="Latest on arXiv"
      count={recent.length}
      empty="No arXiv papers found for this name."
      action={
        <a href={`https://arxiv.org/search/?searchtype=author&query=${encodeURIComponent(name)}`} target="_blank" rel="noreferrer" className="text-xs text-accent hover:underline">
          All on arXiv ↗
        </a>
      }
    >
      {recent.map((p) => {
        const inLibrary = known.has(p.id);
        const pos = p.authors.findIndex((a) => a.split(" ").at(-1) === name.split(" ").at(-1));
        return (
          <li key={p.id} className="text-sm">
            <a
              href={inLibrary ? `/papers/${encodeURIComponent(p.id)}` : p.absUrl}
              target={inLibrary ? undefined : "_blank"}
              rel="noreferrer"
              className="font-medium leading-snug hover:underline"
            >
              <MathText text={p.title} />
            </a>
            <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted">
              <span>{p.publishedAt.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}</span>
              <span>{p.primaryCategory}</span>
              <span>{pos === 0 ? "First author" : `Co-author (${p.authors.length} authors)`}</span>
              {inLibrary && <span className="rounded bg-accent-soft px-1.5 font-medium text-accent">In your library</span>}
            </div>
          </li>
        );
      })}
    </Section>
  );
}

function PaperLine({ paper: p }: { paper: LibraryPaper }) {
  return (
    <div className="text-sm">
      <Link href={`/papers/${encodeURIComponent(p.id)}`} className="font-medium leading-snug hover:underline">
        <MathText text={p.title} />
      </Link>
      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <span>{p.publishedAt.toLocaleDateString(undefined, { year: "numeric", month: "short" })}</span>
        <span>{p.position === 0 ? "First author" : `Author ${p.position + 1} of ${p.authorCount}`}</span>
        {p.read && <Badge tone="read">Read</Badge>}
        {p.queued && <Badge tone="queued">To read</Badge>}
        {p.inProgress && <Badge tone="progress">In progress</Badge>}
        {p.starred && <Badge>Starred</Badge>}
        {p.annotations.length > 0 && <Badge>{p.annotations.length} annotation{p.annotations.length === 1 ? "" : "s"}</Badge>}
        {p.note && <Badge>Notes</Badge>}
      </div>
    </div>
  );
}

function Badge({ children, tone = "default" }: { children: React.ReactNode; tone?: BadgeTone }) {
  return <span className={`rounded-md px-2 py-0.5 font-medium ${BADGE_TONES[tone]}`}>{children}</span>;
}

function Section({
  title,
  count,
  empty,
  action,
  children,
}: {
  title: string;
  count: number;
  empty?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between">
        <h2 className="text-3xl">
          {title} <span className="text-sm font-normal text-faint">{count}</span>
        </h2>
        {action}
      </div>
      {count === 0 && empty ? <p className="text-sm text-muted">{empty}</p> : <ul className="space-y-3">{children}</ul>}
    </section>
  );
}
