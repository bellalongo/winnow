"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { loadFeedCards, type FeedSection } from "./feed-actions";
import { LoadingText } from "./dots";
import { moreKey } from "./feed-scroll";

/**
 * "Show more" for a feed section: fetches the next few paper cards from the server. Remembers (for this
 * tab) how many it loaded, and loads that many again when the feed is rebuilt, e.g. on coming back from a paper.
 */
export function LoadMore(props: {
  view: string;
  range: string;
  section: FeedSection;
  shown: number;
  total: number;
  step?: number;
}) {
  const step = props.step ?? 10;
  const [extra, setExtra] = useState<ReactNode[]>([]);
  const [total, setTotal] = useState(props.total);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();
  const key = moreKey(props.view, props.range, props.section);
  const shown = props.shown + extra.length;
  const left = total - shown;

  useEffect(() => {
    const saved = Number(sessionStorage.getItem(key));
    if (!(saved > 0)) return;
    startTransition(async () => {
      try {
        const res = await loadFeedCards(props.view, props.range, props.section, props.shown, saved);
        setExtra(res.cards);
        setTotal(res.total);
      } catch {
        // Leave the first cards; Show more still works.
      }
    });
    // Only on first render: later changes come from "Show more" itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const more = () =>
    startTransition(async () => {
      try {
        const res = await loadFeedCards(props.view, props.range, props.section, shown, step);
        setExtra((prev) => [...prev, ...res.cards]);
        setTotal(res.total);
        setError(false);
        sessionStorage.setItem(key, String(extra.length + res.cards.length));
      } catch {
        setError(true);
      }
    });

  return (
    <>
      {pending && <span hidden data-feed-restoring />}
      {extra}
      {left > 0 && (
        <button
          onClick={more}
          disabled={pending}
          aria-busy={pending}
          className="block w-full rounded-3xl border border-dashed border-line p-4 text-center text-sm text-muted hover:text-fg disabled:opacity-60"
        >
          {pending ? (
            <LoadingText>Loading</LoadingText>
          ) : error ? (
            "Couldn't load. Try again"
          ) : (
            `Show ${Math.min(step, left)} more`
          )}{" "}
          {!pending && <span className="text-faint">({left} more papers)</span>}
        </button>
      )}
    </>
  );
}
