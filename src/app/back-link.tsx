"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

// The page this tab was on before the current one (within the app), e.g. "/" for the feed.
let previousPath: string | null = null;

/** Put once in the root layout: remembers the previous page as you move around the app. */
export function NavTracker() {
  const pathname = usePathname();
  const current = useRef<string | null>(null);
  useEffect(() => {
    if (current.current !== null && current.current !== pathname) previousPath = current.current;
    current.current = pathname;
  }, [pathname]);
  return null;
}

/** The feed address you last had open (tab and range), kept across tabs and reloads. */
const LAST_FEED = "winnow:last-feed";

/** Put on the feed: remembers its tab and range for "← Feed". */
export function rememberFeed() {
  try {
    localStorage.setItem(LAST_FEED, window.location.pathname + window.location.search);
  } catch {}
}

/**
 * "← Feed": back to the feed on the tab and range you had open (Read, Starred, Last week, ...).
 * When you came straight from the feed it goes back like the browser's Back button, so the feed
 * reappears at once, scrolled where you were; otherwise it opens that same feed address, and the
 * feed scrolls itself back to your place.
 */
export function BackLink({ className, children }: { className?: string; children: React.ReactNode }) {
  const router = useRouter();
  const [href, setHref] = useState("/");
  // After hydrating (the server can't see localStorage).
  useEffect(() => {
    try {
      const last = localStorage.getItem(LAST_FEED);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage once
      if (last?.startsWith("/") && !last.startsWith("//")) setHref(last);
    } catch {}
  }, []);
  return (
    <Link
      href={href}
      className={className}
      onClick={(e) => {
        if (previousPath !== "/" || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        router.back();
      }}
    >
      {children}
    </Link>
  );
}
