import Link from "next/link";
import { StarIcon } from "./icons";
import type { FeedPaper } from "@/lib/feed";
import type { LocalDigest } from "@/lib/local-digest";
import type { Reason } from "@/lib/relevance";
import type { PaperInsights as Insights } from "@/db/schema";
import { setPaperStatus, toggleInProgress, toggleQueue, toggleStar } from "./actions";
import { Highlight } from "./highlight";
import { PaperInsights } from "./paper-insights";
import { STATUS } from "./status";
import { MathText } from "./math-text";
import { ToggleButton } from "./toggle-button";

const MAX_AUTHORS = 8;

export function PaperCard({
  paper,
  keywords,
  local,
  insights = null,
  autoFigures = false,
  rank,
}: {
  paper: FeedPaper;
  keywords: string[];
  local: LocalDigest;
  insights?: Insights | null;
  /** Load figures automatically when the card scrolls into view. */
  autoFigures?: boolean;
  /** Position in the Top 5, if it's one. */
  rank?: number;
}) {
  const shown = paper.authors.slice(0, MAX_AUTHORS);
  const hidden = paper.authors.slice(MAX_AUTHORS);
  const isRead = paper.status === "read";
  const href = `/papers/${encodeURIComponent(paper.id)}`;

  return (
    <article
      data-paper-id={paper.id}
      className={`rounded-3xl border bg-surface p-4 sm:p-6 bubble bubble-hover transition hover:-translate-y-0.5 ${
        rank ? "border-accent-solid/40 ring-1 ring-accent-solid/15" : "border-line"
      } ${paper.status === "skipped" ? "opacity-50" : ""}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="space-y-2">
            {(paper.relevance > 0 || rank) && <RelevanceRow paper={paper} rank={rank} />}

            <div className="flex items-start gap-2">
              <div className="shrink-0">
                <ToggleButton
                  on={!!paper.starred}
                  action={toggleStar.bind(null, paper.id)}
                  className="-my-[3px] -ml-1 flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-full transition hover:scale-110 hover:bg-chip"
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
              <h3 className="text-[15px] font-bold leading-snug">
                <Link href={href} className="hover:underline" title="Open reader">
                  <MathText text={paper.title} renderText={(s) => <Highlight text={s} keywords={keywords} />} />
                </Link>
              </h3>
            </div>

            <div className="text-sm leading-relaxed text-muted">
              {shown.map((a, i) => (
                <span key={a.id}>
                  {i > 0 && ", "}
                  <AuthorName author={a} />
                </span>
              ))}
              {hidden.length > 0 && <span className="text-faint"> +{hidden.length} more</span>}
            </div>
          </div>

          <PaperInsights paperId={paper.id} initial={insights} local={local} auto={autoFigures} />

          <details className="group text-sm">
            <summary className="cursor-pointer list-none text-muted hover:text-fg">
              <span className="group-open:hidden">Show abstract ▾</span>
              <span className="hidden group-open:inline">Hide abstract ▴</span>
            </summary>
            <p className="mt-2 break-words leading-relaxed text-fg-2">
              <MathText text={paper.abstract} renderText={(s) => <Highlight text={s} keywords={keywords} />} />
            </p>
            {hidden.length > 0 && (
              <div className="mt-2 text-muted">
                Also by:{" "}
                {hidden.map((a, i) => (
                  <span key={a.id}>
                    {i > 0 && ", "}
                    <AuthorName author={a} />
                  </span>
                ))}
              </div>
            )}
          </details>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="font-mono">{paper.id}</span>
            {paper.categories.map((c) => (
              <span
                key={c}
                className={`rounded-md px-2 py-0.5 ${c === paper.primaryCategory ? "bg-line text-fg" : "bg-chip"}`}
              >
                {c}
              </span>
            ))}
            <span>{paper.publishedAt.toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
            <Link href={href} className="font-medium text-accent hover:underline">
              Read &amp; annotate
            </Link>
            <a href={paper.absUrl} target="_blank" rel="noreferrer" className="hover:underline">
              arXiv ↗
            </a>
            {paper.annotationCount > 0 && (
              <Link
                href={href}
                className="rounded-md bg-accent-soft px-2 py-0.5 font-medium text-accent hover:underline"
              >
                {paper.annotationCount} annotation{paper.annotationCount === 1 ? "" : "s"}
              </Link>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-stretch gap-1.5 border-t border-line pt-3 text-center sm:w-[7.25rem] sm:flex-col sm:border-0 sm:pt-0 [&>*]:flex-auto [&>*]:whitespace-nowrap sm:[&>*]:flex-none">
          <ToggleButton
            on={!!paper.queued}
            action={toggleQueue.bind(null, paper.id)}
            className="w-full rounded-md px-1.5 py-1 text-xs font-medium sm:px-2"
            onClass={STATUS.queuedOn}
            offClass={STATUS.queuedOff}
            onTitle="Remove from your To read list"
            offTitle="Add to your To read list"
            onContent="✓ To read"
            offContent="+ To read"
          />
          <ToggleButton
            on={!!paper.inProgress}
            action={toggleInProgress.bind(null, paper.id)}
            className="w-full whitespace-nowrap rounded-md px-1.5 py-1 text-xs font-medium"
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
            className="w-full rounded-md px-1.5 py-1 text-xs font-medium sm:px-2"
            onClass={STATUS.readOn}
            offClass={STATUS.off}
            onContent="✓ Read"
            offContent="Mark read"
          />
          <ToggleButton
            on={paper.status === "skipped"}
            action={setPaperStatus.bind(null, paper.id, paper.status === "skipped" ? "new" : "skipped")}
            className="w-full px-1 py-1 text-xs text-faint hover:text-fg sm:px-2"
            onContent="Unskip"
            offContent="Skip"
          />
        </div>
      </div>
    </article>
  );
}

function AuthorName({ author }: { author: FeedPaper["authors"][number] }) {
  const style = author.flagged
    ? "font-semibold text-amber-700 dark:text-amber-400"
    : author.readCount > 0
      ? "font-medium text-fg underline decoration-dotted underline-offset-2"
      : "";
  const title = author.flagged
    ? "Saved author. Click for their author page."
    : author.readCount > 0
      ? `You've read ${author.readCount} paper${author.readCount > 1 ? "s" : ""} by them. Click for their author page.`
      : "Their papers, your notes on them, institution, and research areas";

  return (
    <Link href={`/authors/${author.id}`} className={`hover:text-accent hover:underline ${style}`} title={title}>
      {author.flagged && "★ "}
      {author.name}
    </Link>
  );
}

function reasonText(r: Reason) {
  if (r.kind === "keyword") return r.keyword;
  if (r.kind === "flagged") return `★ ${r.name}`;
  return `read before: ${r.name}${r.count > 1 ? ` ×${r.count}` : ""}`;
}

function RelevanceRow({ paper, rank }: { paper: FeedPaper; rank?: number }) {
  const breakdown = [
    `Relevance ${paper.relevance}/100 (${paper.score} pts)`,
    ...paper.reasons.map((r) => `+${r.points}  ${reasonText(r)}`),
    "",
    "Keyword in title +3, in abstract +1, saved author +5, author you've read +2.",
  ].join("\n");

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      {rank && <span className="btn-primary rounded-md px-2 py-0.5 font-semibold">#{rank}</span>}
      <span
        className="flex items-center gap-1.5 rounded-md bg-chip py-0.5 pl-2 pr-2.5 ring-1 ring-line"
        title={breakdown}
      >
        <span className="font-semibold text-fg">Relevance {paper.relevance}</span>
        <span className="font-mono text-[11px] leading-none tracking-tighter text-accent" aria-hidden>
          {"█".repeat(Math.round(paper.relevance / 10))}
          <span className="text-line">{"░".repeat(10 - Math.round(paper.relevance / 10))}</span>
        </span>
      </span>
      {/* Keywords are already highlighted in the title/abstract; only author reasons get a chip. */}
      {paper.reasons
        .filter((r) => r.kind !== "keyword")
        .map((r, i) => (
          <span
            key={i}
            className={`rounded-md px-2 py-0.5 ${
              r.kind === "flagged"
                ? "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200"
                : "bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200"
            }`}
          >
            {reasonText(r)}
          </span>
        ))}
    </div>
  );
}
