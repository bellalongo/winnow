"use client";

import { useState, useTransition, type ReactNode } from "react";
import { loadFeedCards, type FeedSection } from "./feed-actions";
import { LoadingText } from "./dots";

/** "Show more" for a feed section: fetches the next few paper cards from the server. */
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
  const shown = props.shown + extra.length;
  const left = total - shown;

  const more = () =>
    startTransition(async () => {
      try {
        const res = await loadFeedCards(props.view, props.range, props.section, shown, step);
        setExtra((prev) => [...prev, ...res.cards]);
        setTotal(res.total);
        setError(false);
      } catch {
        setError(true);
      }
    });

  return (
    <>
      {extra}
      {left > 0 && (
        <button
          onClick={more}
          disabled={pending}
          aria-busy={pending}
          className="block w-full rounded-3xl border border-dashed border-line p-4 text-center text-sm text-muted hover:text-fg disabled:opacity-60"
        >
          {pending ? <LoadingText>Loading</LoadingText> : error ? "Couldn't load. Try again" : `Show ${Math.min(step, left)} more`}{" "}
          {!pending && <span className="text-faint">({left} more papers)</span>}
        </button>
      )}
    </>
  );
}
