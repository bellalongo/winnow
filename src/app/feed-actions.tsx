"use server";

import { getFeed, inboxSince, VIEWS, type View } from "@/lib/feed";
import { getLocalDigests } from "@/lib/digests";
import { getCachedInsights } from "@/lib/insights";
import { isRange } from "@/lib/ranges";
import { requireUser } from "@/lib/session";
import { PaperCard } from "./paper-card";

const TOP_N = 5;

export type FeedSection = "matches" | "rest";

/**
 * The papers in one section of the feed, the same list and order the home page shows, from `offset` on.
 * The home page sends the first few cards; "Show more" asks for the next ones here.
 */
export async function loadFeedCards(viewArg: string, rangeArg: string, section: FeedSection, offset: number, count: number) {
  const user = await requireUser();
  const view: View = VIEWS.includes(viewArg as View) ? (viewArg as View) : "new";
  const range = isRange(rangeArg) ? rangeArg : "today";
  const since = await inboxSince(user.id, range);
  const { papers, keywords } = await getFeed(user.id, view, since);
  const isInbox = view === "new";
  const list =
    section === "matches"
      ? isInbox
        ? papers.filter((p) => p.score > 0).slice(TOP_N)
        : []
      : isInbox
        ? papers.filter((p) => p.score === 0)
        : papers;
  const start = Math.max(0, Math.floor(offset));
  const slice = list.slice(start, start + Math.min(50, Math.max(1, Math.floor(count))));
  const [insights, digests] = await Promise.all([getCachedInsights(slice.map((p) => p.id)), getLocalDigests(slice)]);
  return {
    cards: slice.map((p) => (
      <PaperCard
        key={p.id}
        paper={p}
        keywords={keywords}
        insights={insights.get(p.id)}
        local={digests.get(p.id)!}
        autoFigures={section === "matches" || !isInbox}
      />
    )),
    total: list.length,
  };
}
