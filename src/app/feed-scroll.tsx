"use client";

import { useEffect } from "react";
import { rememberFeed } from "./back-link";

/** Where "Show more" keeps how many extra cards a section had loaded (for this tab). */
export const moreKey = (view: string, range: string, section: string) => `winnow:more:${view}:${range}:${section}`;

type Spot = { id: string | null; offset: number; y: number };

/**
 * Brings you back to where you were in the feed after opening a paper, even when the feed had to be
 * rebuilt (you marked the paper read, took notes, or were away a while). Remembers, for this tab, the
 * paper at the top of the screen; on return it waits for "Show more" to reload its cards, then scrolls
 * that paper back into place, or to the same height if the paper has left this list.
 */
export function FeedScroll({ view, range }: { view: string; range: string }) {
  useEffect(() => {
    rememberFeed();
    const key = `winnow:spot:${view}:${range}`;
    let restoring = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const save = () => {
      if (restoring) return;
      const cards = document.querySelectorAll<HTMLElement>("[data-paper-id]");
      const first = [...cards].find((c) => c.getBoundingClientRect().bottom > 80);
      const spot: Spot = {
        id: first?.dataset.paperId ?? null,
        offset: first ? first.getBoundingClientRect().top : 0,
        y: window.scrollY,
      };
      sessionStorage.setItem(key, JSON.stringify(spot));
    };

    let saved: Spot | null = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
    } catch {}
    // Only when the page came back at the top: if the browser already restored the spot, leave it.
    if (saved && saved.y > 0 && window.scrollY < 50) {
      restoring = true;
      const spot = saved;
      const start = performance.now();
      const attempt = () => {
        if (!restoring) return;
        const loading = document.querySelector("[data-feed-restoring]");
        const card = spot.id ? document.querySelector<HTMLElement>(`[data-paper-id="${CSS.escape(spot.id)}"]`) : null;
        const timedOut = performance.now() - start > 5000;
        if (card && !loading) {
          window.scrollTo(0, card.getBoundingClientRect().top + window.scrollY - spot.offset);
        } else if (timedOut || !loading) {
          window.scrollTo(0, Math.min(spot.y, document.documentElement.scrollHeight - window.innerHeight));
        } else {
          timer = setTimeout(attempt, 100);
          return;
        }
        restoring = false;
      };
      timer = setTimeout(attempt, 50);
    }

    let scrollTimer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(save, 150);
    };
    // Clicking into a paper saves right away, in case the last scroll hasn't been saved yet.
    const onClick = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.("a[href]")) save();
    };
    const stop = () => (restoring = false); // you scrolled yourself: don't jump
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("click", onClick, true);
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchmove", stop, { passive: true });
    window.addEventListener("keydown", stop);
    return () => {
      restoring = false;
      clearTimeout(timer);
      clearTimeout(scrollTimer);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchmove", stop);
      window.removeEventListener("keydown", stop);
    };
  }, [view, range]);
  return null;
}
