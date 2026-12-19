import { Suspense } from "react";
import Link from "next/link";
import { getInterests } from "@/lib/feed";
import { recommendedTerms } from "@/lib/recommend";
import { requireUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { relatedTerms, searchTerm, type TermHit } from "@/lib/term-search";
import { KIND_LABELS, TERM_KINDS, termHref, type TermKind } from "@/lib/terms";
import { addKeyword } from "../actions";
import { AppearanceSync } from "../appearance";
import { Highlight } from "../highlight";
import { MathText } from "../math-text";
import { BADGE_TONES, type BadgeTone } from "../status";

export const metadata = { title: "Papers by term · Winnow" };

const SHOW = 60;
/** Time filters, counted back from the newest paper you've fetched. */
const RANGES = [
  { key: "1", label: "Last day", days: 1 },
  { key: "3", label: "Last 3 days", days: 3 },
  { key: "7", label: "Last week", days: 7 },
] as const;
type RangeKey = (typeof RANGES)[number]["key"];
const DEFAULT_RANGE: RangeKey = "7";

export default function TermsPage(props: PageProps<"/terms">) {
  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-5 py-10">
      <Link href="/" className="text-sm text-muted hover:text-fg">
        ← Feed
      </Link>
      <Suspense fallback={<p className="text-sm text-muted">Finding papers…</p>}>
        <Results {...props} />
      </Suspense>
    </main>
  );
}

async function Results({ searchParams }: PageProps<"/terms">) {
  const params = await searchParams;
  const q = String(params.q ?? "").trim();
  const kind: TermKind = TERM_KINDS.includes(params.kind as TermKind) ? (params.kind as TermKind) : "term";
  const all = params.show === "all";
  const user = await requireUser();
  const rangeKey: RangeKey = RANGES.some((r) => r.key === params.since) ? (params.since as RangeKey) : DEFAULT_RANGE;
  const [settings, { hits: allHits, newest }, { keywords }, suggested] = await Promise.all([
    getSettings(user.id),
    searchTerm(user.id, q, kind),
    getInterests(user.id),
    recommendedTerms(user.id),
  ]);
  const suggestions = suggested.filter((t) => t.term.toLowerCase() !== q.toLowerCase());
  const cutoff = (days: number) => (newest ? new Date(newest.getTime() - days * 86_400_000) : null);
  const inRange = (days: number) => {
    const c = cutoff(days);
    return c ? allHits.filter((h) => h.publishedAt >= c) : allHits;
  };
  const range = RANGES.find((r) => r.key === rangeKey)!;
  const hits = inRange(range.days);
  const related = relatedTerms(hits, q);
  const isKeyword = keywords.some((k) => k.toLowerCase() === q.toLowerCase());
  const linkTo = (extra: Record<string, string>) =>
    `/terms?${new URLSearchParams({ q, ...(kind !== "term" && { kind }), ...(rangeKey !== DEFAULT_RANGE && { since: rangeKey }), ...extra })}`;
  const sinceText = (days: number) =>
    cutoff(days)?.toLocaleDateString(undefined, { month: "short", day: "numeric" }) ?? "";
  const shown = all ? hits : hits.slice(0, SHOW);
  // Papers you've saved (read, starred, queued, or annotated) that are older than the range.
  const rangeStart = cutoff(range.days);
  const olderSaved = rangeStart
    ? allHits.filter((h) => h.publishedAt < rangeStart && (h.status === "read" || h.starred || h.queued || h.inProgress || h.annotated))
    : [];
  const read = hits.filter((h) => h.status === "read").length;

  return (
    <div className="space-y-6">
      <AppearanceSync settings={settings} />

      <header className="space-y-4 rounded-3xl border border-line bg-surface p-6">
        <form action="/terms" className="flex gap-2">
          <input
            name="q"
            defaultValue={kind === "term" ? q : ""}
            placeholder="Search a term in your library, e.g. tidal disruption"
            className="flex-1 rounded-md border border-line bg-bg px-4 py-1.5 text-sm"
          />
          {rangeKey !== DEFAULT_RANGE && <input type="hidden" name="since" value={rangeKey} />}
          <button className="rounded-md btn-primary px-4 py-1.5 text-sm font-medium">Search</button>
        </form>

        {suggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-xs font-bold text-accent" title="Key terms that keep coming up in papers you've saved, read, starred, or annotated">
              ✦ Suggested for you
            </span>
            {suggestions.map((t) => (
              <Link
                key={t.term}
                href={termHref(t.term)}
                title={`In ${t.count} of your saved papers`}
                className="rounded-md bg-accent-soft px-2.5 py-0.5 text-xs text-accent ring-1 ring-line hover:ring-accent"
              >
                {t.term} <span className="opacity-60">{t.count}</span>
              </Link>
            ))}
          </div>
        )}

        {q && (
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[13px] font-bold text-accent">{KIND_LABELS[kind]}</p>
              <h1 className="text-5xl">{q}</h1>
              <p className="mt-1 text-sm text-muted">
                {hits.length} paper{hits.length === 1 ? "" : "s"} in your library
                {` since ${sinceText(range.days)}`}
                {hits.length > 0 && ` · ${read} read by you`}
                {kind !== "term" && " · detected from titles and abstracts"}
              </p>
            </div>
            {kind === "term" &&
              (isKeyword ? (
                <span className="rounded-md bg-accent-soft px-3 py-1.5 text-sm font-medium text-accent">✓ One of your keywords</span>
              ) : (
                <form action={addKeyword}>
                  <input type="hidden" name="value" value={q} />
                  <button
                    className="rounded-md border border-line px-4 py-1.5 text-sm hover:bg-chip"
                    title="Papers mentioning it will rank higher in your feed"
                  >
                    + Add to my keywords
                  </button>
                </form>
              ))}
          </div>
        )}

        {q && (
          <nav className="flex w-fit flex-wrap gap-1 rounded-md bg-chip p-1 text-sm" aria-label="Time range">
            {RANGES.map((r) => (
              <Link
                key={r.key}
                href={`/terms?${new URLSearchParams({ q, ...(kind !== "term" && { kind }), ...(r.key !== DEFAULT_RANGE && { since: r.key }) })}`}
                title={`Submitted since ${sinceText(r.days)} (counting back from your newest paper)`}
                className={`rounded-md px-4 py-1 transition ${
                  r.key === rangeKey ? "bg-surface font-medium text-fg shadow-sm" : "text-muted hover:bg-surface/60 hover:text-fg"
                }`}
              >
                {r.label} <span className="text-faint">{inRange(r.days).length}</span>
              </Link>
            ))}
          </nav>
        )}

        {related.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-xs text-muted">Often appears with</span>
            {related.map((r) => (
              <Link
                key={r.term}
                href={termHref(r.term)}
                className="rounded-md bg-chip px-2.5 py-0.5 text-xs text-fg-2 ring-1 ring-line hover:bg-accent-soft hover:text-accent"
              >
                {r.term} <span className="text-faint">{r.count}</span>
              </Link>
            ))}
          </div>
        )}
      </header>

      {!q ? (
        <p className="rounded-3xl border border-dashed border-line p-8 text-center text-sm text-muted">
          Type a term above, or click a key term, method, or software name on any paper.
        </p>
      ) : hits.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line p-8 text-center text-sm text-muted">
          {allHits.length > 0
            ? `No papers about “${q}” since ${sinceText(range.days)}.${rangeKey !== "7" ? " Try a longer range." : ""}`
            : `No papers in your library mention “${q}” yet. Fetch a wider date range to search more papers.`}
        </p>
      ) : (
        <ol className="space-y-3">
          {shown.map((h) => (
            <HitCard key={h.id} h={h} q={q} kind={kind} />
          ))}
          {shown.length < hits.length && (
            <li>
              <Link
                href={linkTo({ show: "all" })}
                className="block rounded-3xl border border-dashed border-line p-4 text-center text-sm text-muted hover:text-fg"
              >
                Show all {hits.length} papers
              </Link>
            </li>
          )}
        </ol>
      )}

      {q && olderSaved.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-3xl">
            <span className="text-accent">*</span> From your papers
            <span className="ml-2 font-mono text-xs text-muted">
              {olderSaved.length} older than {sinceText(range.days)}
            </span>
          </h2>
          <ol className="space-y-3">
            {olderSaved.map((h) => (
              <HitCard key={h.id} h={h} q={q} kind={kind} />
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function HitCard({ h, q, kind }: { h: TermHit; q: string; kind: TermKind }) {
  const href = `/papers/${encodeURIComponent(h.id)}`;
  return (
    <li className="rounded-3xl border border-line bg-surface p-5 bubble">
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {h.status === "read" && <Badge tone="read">Read</Badge>}
        {h.queued && <Badge tone="queued">To read</Badge>}
        {h.inProgress && <Badge tone="progress">In progress</Badge>}
        {h.starred && <Badge>★ Starred</Badge>}
        <span className="text-faint">{h.publishedAt.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}</span>
      </div>
      <h2 className="mt-2 font-sans text-base font-bold leading-snug">
        <Link href={href} className="hover:underline">
          <MathText text={h.title} renderText={(s) => (kind === "term" ? <Highlight text={s} keywords={[q]} /> : s)} />
        </Link>
      </h2>
      <p className="mt-1 text-sm text-muted">
        {h.authors.map((a, i) => (
          <span key={a.id}>
            {i > 0 && ", "}
            <Link href={`/authors/${a.id}`} className="hover:text-accent hover:underline">
              {a.name}
            </Link>
          </span>
        ))}
        {h.authorCount > h.authors.length && <span className="text-faint"> +{h.authorCount - h.authors.length} more</span>}
      </p>
      {h.snippet && (
        <p className="mt-2 text-sm leading-relaxed text-fg-2">
          <MathText text={h.snippet} renderText={(s) => <Highlight text={s} keywords={[q]} />} />
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-1">
        {h.digest.keywords.map((k) => (
          <Link
            key={k}
            href={termHref(k)}
            className={`rounded-md px-2.5 py-0.5 text-xs ring-1 ${
              k.toLowerCase() === q.toLowerCase()
                ? "bg-accent-soft text-accent ring-accent-solid/40"
                : "bg-chip text-fg-2 ring-line hover:bg-accent-soft hover:text-accent"
            }`}
          >
            {k}
          </Link>
        ))}
      </div>
    </li>
  );
}

function Badge({ children, tone = "default" }: { children: React.ReactNode; tone?: BadgeTone }) {
  return <span className={`rounded-md px-2 py-0.5 font-medium ${BADGE_TONES[tone]}`}>{children}</span>;
}
