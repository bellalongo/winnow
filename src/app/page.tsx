import { Suspense } from "react";
import Link from "next/link";
import { and, asc, count, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getFeed, getViewCounts, inboxSince, VIEWS, type View } from "@/lib/feed";
import { RANGES, isRange, type Range } from "@/lib/ranges";
import { addKeyword, removeInterest } from "./actions";
import { ASTRO_CATEGORIES } from "@/lib/astro";
import { requireUser } from "@/lib/session";
import { getCachedInsights } from "@/lib/insights";
import { getLocalDigests } from "@/lib/digests";
import { getSettings, needsTutorial } from "@/lib/settings";
import { AppearanceSync } from "./appearance";
import { SubfieldChips } from "./subfield-chips";
import { signOut } from "./login/actions";
import { FetchButton } from "./fetch-button";
import { PaperCard } from "./paper-card";
import { LoadMore } from "./load-more";
import { Tutorial } from "./tutorial";

const VIEW_LABELS: Record<View, string> = {
  new: "Inbox",
  queue: "To read",
  progress: "In progress",
  starred: "Starred",
  read: "Read",
  all: "All",
};
const VIEW_HINTS: Record<View, string> = {
  new: "Everything you haven't read or skipped yet, in your subfields",
  queue: "Papers you've added with “+ To read”",
  progress: "Papers you've marked “In progress”",
  starred: "Papers you starred",
  read: "Papers you've marked read",
  all: "Every fetched paper in your subfields",
};
const TOP_N = 5;
/** How many cards of "More matches" and of the rest are sent with the page. */
const MORE_FIRST = 5;
const REST_FIRST = 10;
/** The All tab is long, so it goes 5 at a time like More matches. */
const ALL_FIRST = 5;
/** To read is orange and Read is green everywhere, so the tab counts match the buttons. */
const TAB_COUNT: Partial<Record<View, string>> = {
  queue: "font-bold text-orange-600 dark:text-orange-300",
  progress: "font-bold text-sky-700 dark:text-sky-300",
  read: "font-bold text-emerald-700 dark:text-emerald-300",
};

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 px-3 py-8 sm:px-5 sm:py-10">
      <Suspense fallback={<div className="h-5" />}>
        <UserBar searchParams={searchParams} />
      </Suspense>
      <header className="bubble relative z-20 rounded-3xl border bg-surface">
        {/* Title bar of an old terminal window */}
        <div className="flex items-center justify-between rounded-t-[calc(var(--radius-3xl)-1.5px)] border-b-[1.5px] border-[var(--ink)] bg-accent-solid px-4 py-1.5 font-mono text-[11px] text-on-accent">
          <span className="flex gap-1.5" aria-hidden>
            <span className="h-2.5 w-2.5 border-[1.5px] border-current" />
            <span className="h-2.5 w-2.5 border-[1.5px] border-current" />
            <span className="h-2.5 w-2.5 border-[1.5px] border-current" />
          </span>
          <span>~/astro-ph — winnow</span>
          <span aria-hidden>✦ ✧</span>
        </div>
        <div className="relative flex flex-wrap items-center justify-between gap-4 px-7 py-6">
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-b-3xl">
            <BannerStars />
          </div>
          <div className="relative">
            <h1 className="text-6xl">
              <span className="text-accent">&gt;</span> Winnow<span className="cursor text-accent">▌</span>
            </h1>
            <p className="mt-1 font-mono text-xs text-muted">today&apos;s astro-ph, ranked by what you care about</p>
          </div>
          <div className="relative">
            <Suspense fallback={<div className="h-9 w-64" />}>
              <FetchButton />
            </Suspense>
          </div>
        </div>
      </header>

      <Suspense fallback={<div className="h-10" />}>
        <Interests />
      </Suspense>

      <Suspense fallback={<p className="text-sm text-muted">Loading papers…</p>}>
        <Feed searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function UserBar({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const user = await requireUser();
  const replay = (await searchParams).tour === "1";
  const [settings, [{ saved }], firstVisit] = await Promise.all([
    getSettings(user.id),
    db
      .select({ saved: count() })
      .from(schema.userAuthors)
      .where(and(eq(schema.userAuthors.userId, user.id), eq(schema.userAuthors.flagged, true))),
    needsTutorial(user.id),
  ]);
  return (
    <div className="-mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 whitespace-nowrap font-mono text-[11px] text-muted sm:justify-end">
      <AppearanceSync settings={settings} />
      {(firstVisit || replay) && <Tutorial replay={replay} />}
      {/* Add and find papers · what you've collected · your account */}
      <Link href="/papers#add" className="hover:text-fg hover:underline" title="Add a paper by arXiv link or ID">
        + Add paper
      </Link>
      <Link href="/terms" className="hover:text-fg hover:underline">
        Search terms
      </Link>
      <span className="hidden text-faint sm:inline">|</span>
      <Link href="/papers" className="hover:text-fg hover:underline">
        My papers
      </Link>
      <Link href="/glossary" className="hover:text-fg hover:underline" title="Key terms you've saved while reading">
        Glossary
      </Link>
      <Link href="/authors" className="hover:text-fg hover:underline" title="Your saved authors">
        ★ Saved <span className="font-bold text-accent">{saved}</span>
      </Link>
      <span className="hidden text-faint sm:inline">|</span>
      <Link href="/settings" className="hover:text-fg hover:underline">
        Settings
      </Link>
      <form action={signOut}>
        <button className="font-mono text-[11px] hover:text-fg hover:underline">Sign out</button>
      </form>
    </div>
  );
}

async function Interests() {
  const user = await requireUser();
  const rows = await db
    .select()
    .from(schema.interests)
    .where(eq(schema.interests.userId, user.id))
    .orderBy(asc(schema.interests.value));
  const selected = new Set(rows.filter((r) => r.kind === "category").map((r) => r.value));
  const keywords = rows.filter((r) => r.kind === "keyword");
  const scope =
    selected.size === 0
      ? "all of astro-ph"
      : ASTRO_CATEGORIES.filter((c) => selected.has(c.code)).map((c) => c.code.replace("astro-ph.", "")).join(", ");

  return (
    <details
      className="group rounded-3xl border border-line bg-panel px-5 py-4"
      open={keywords.length === 0}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm">
        <span>
          <span className="font-medium">Your interests</span>
          <span className="ml-2 text-muted">
            {scope} ·{" "}
            {keywords.length === 0 ? (
              "no keywords yet"
            ) : (
              <>
                {keywords.length === 1 ? "keyword" : "keywords"}:{" "}
                <span className="text-fg-2">{keywords.map((k) => k.value).join(", ")}</span>
              </>
            )}
          </span>
        </span>
        <span className="text-faint transition group-open:rotate-180">▾</span>
      </summary>

      <div className="mt-4 space-y-4 text-sm">
        <div>
          <p className="text-sm font-bold text-muted">
            astro-ph subfields
          </p>
          <SubfieldChips
            categories={ASTRO_CATEGORIES.map(({ code, label }) => ({ code, label }))}
            selected={[...selected]}
          />
        </div>

        <div>
          <p className="text-sm font-bold text-muted">
            Keywords
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {keywords.map((i) => (
              <li key={i.id} className="flex items-center rounded-md border border-line bg-surface py-0.5 pl-3 pr-1">
                {i.value}
                <form action={removeInterest.bind(null, i.id)}>
                  <button className="ml-1 rounded-md px-1.5 text-faint hover:text-red-500" aria-label={`Remove ${i.value}`}>
                    ×
                  </button>
                </form>
              </li>
            ))}
            {keywords.length === 0 && <li className="text-faint">None yet. Add a few below to get recommendations.</li>}
          </ul>
          <form action={addKeyword} className="mt-2 flex gap-2">
            <input
              name="value"
              required
              placeholder="e.g. stellar flares, M dwarfs, JWST"
              className="flex-1 rounded-md border border-line bg-surface px-4 py-1.5"
            />
            <button className="rounded-md btn-primary px-4 py-1.5 font-medium">
              Add
            </button>
          </form>
        </div>
      </div>
    </details>
  );
}

async function Feed({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const params = await searchParams;
  const raw = params.view;
  const view: View = VIEWS.includes(raw as View) ? (raw as View) : "new";
  const range: Range = isRange(params.range) ? params.range : "today";
  const user = await requireUser();
  const since = await inboxSince(user.id, range);
  const [{ papers, keywords }, counts] = await Promise.all([getFeed(user.id, view, since), getViewCounts(user.id, since)]);
  const rangeText = range === "today" ? "the latest listing" : RANGES[range].label.toLowerCase();

  const isInbox = view === "new";
  const matches = isInbox ? papers.filter((p) => p.score > 0) : [];
  const top = matches.slice(0, TOP_N);
  const moreMatches = matches.slice(TOP_N);
  const rest = isInbox ? papers.filter((p) => p.score === 0) : papers;
  // Only the first few of each list are sent with the page; "Show more" fetches the rest.
  const visibleMore = moreMatches.slice(0, MORE_FIRST);
  const restStep = view === "all" ? ALL_FIRST : REST_FIRST;
  const visibleRest = rest.slice(0, restStep);
  const onScreen = [...top, ...visibleMore, ...visibleRest];
  // Already-generated figures/digests render immediately; the rest load as you scroll.
  const [insights, digests] = await Promise.all([getCachedInsights(onScreen.map((p) => p.id)), getLocalDigests(onScreen)]);
  // Figures load automatically for matches and for lists you built; on demand for the rest of the inbox.
  const card = (p: (typeof papers)[number], opts: { rank?: number; autoFigures?: boolean } = {}) => (
    <PaperCard key={p.id} paper={p} keywords={keywords} insights={insights.get(p.id)} local={digests.get(p.id)!} {...opts} />
  );

  return (
    <div className="space-y-6">
      <nav className="flex w-fit flex-wrap gap-1 rounded-md bg-chip p-1 font-mono text-xs">
        {VIEWS.map((v) => (
          <Link
            key={v}
            href={`/?${new URLSearchParams({ ...(v !== "new" && { view: v }), ...(range !== "today" && { range }) })}`}
            title={VIEW_HINTS[v]}
            className={`rounded-md px-4 py-1.5 transition ${
              v === view ? "bg-surface font-medium text-fg shadow-sm" : "text-muted hover:bg-surface/60 hover:text-fg"
            }`}
          >
            {VIEW_LABELS[v]} <span className={TAB_COUNT[v] ?? "text-faint"}>{counts[v]}</span>
          </Link>
        ))}
      </nav>

      {papers.length === 0 && <EmptyState view={view} total={counts.all} rangeText={rangeText} />}

      {top.length > 0 && (
        <Section title={`Top ${top.length} for you`}>
          {top.map((p, i) => card(p, { rank: i + 1, autoFigures: true }))}
        </Section>
      )}

      {moreMatches.length > 0 && (
        <Section title="More matches">
          {visibleMore.map((p) => card(p, { autoFigures: true }))}
          <LoadMore
            key={`m-${view}-${range}`}
            view={view}
            range={range}
            section="matches"
            shown={visibleMore.length}
            total={moreMatches.length}
            step={MORE_FIRST}
          />
        </Section>
      )}

      {rest.length > 0 && (
        <Section
          title={isInbox ? (matches.length ? "Everything else" : "New in astro-ph") : VIEW_LABELS[view]}
        >
          {visibleRest.map((p) => card(p, { autoFigures: !isInbox }))}
          <LoadMore
            key={`r-${view}-${range}`}
            view={view}
            range={range}
            section="rest"
            shown={visibleRest.length}
            total={rest.length}
            step={restStep}
          />
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-3xl">
          <span className="text-accent">*</span> {title}
        </h2>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function EmptyState({ view, total, rangeText }: { view: View; total: number; rangeText: string }) {
  const message =
    total === 0
      ? "No papers yet. Click “Fetch papers” to pull the latest astro-ph listings."
      : view === "new"
        ? `You're all caught up on ${rangeText}. Pick a longer range next to “Fetch papers”, or fetch again.`
        : view === "queue"
          ? "Your To read list is empty. Click “+ To read” on any paper to save it here."
          : view === "progress"
            ? "Nothing in progress. Click “In progress” on a paper you've started to keep it here."
            : view === "starred"
          ? "No starred papers yet. Click ☆ on a paper to save it here."
          : "Nothing here yet.";
  return <p className="rounded-3xl border border-dashed border-line p-8 text-center text-sm text-muted">{message}</p>;
}

/** A few ASCII stars scattered across the banner. */
function BannerStars() {
  const stars: [string, string, string][] = [
    ["*", "8%", "62%"], ["·", "18%", "38%"], ["✦", "12%", "48%"], ["+", "72%", "58%"], ["·", "30%", "70%"],
    ["✧", "76%", "44%"], ["·", "62%", "66%"], ["*", "84%", "52%"], [".", "22%", "56%"], ["⋆", "58%", "40%"],
  ];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 font-mono text-accent">
      {stars.map(([g, top, left], i) => (
        <span key={i} className={`absolute ${i % 3 === 0 ? "cursor" : ""}`} style={{ top, left, opacity: 0.55, animationDuration: `${1.6 + i * 0.37}s` }}>
          {g}
        </span>
      ))}
    </div>
  );
}
