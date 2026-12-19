"use client";

import { useEffect, useRef, useState } from "react";

/** Anything loading: buttons waiting on the server (aria-busy / data-loading) and "Loading…" text. */
const BUSY = '[aria-busy="true"], [data-loading]';
/** Quick things (most clicks) finish before this, so the planet only appears for real waits. */
const DELAY_MS = 400;

/**
 * Whenever anything is loading (a page you clicked through to, a button waiting on the server, a
 * "Loading…" message), the mouse cursor becomes the Winnow planet with its ring spinning. Browsers only
 * allow still images as cursors, so this hides the real one (globals.css) and draws the planet at the
 * mouse instead. Only for waits longer than DELAY_MS, so quick clicks don't flash it. Mouse and trackpad only.
 */
export function BusyCursor() {
  const [busy, setBusy] = useState(false);
  const el = useRef<HTMLDivElement>(null);
  const pos = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const root = document.documentElement;
    root.dataset.busyCursor = "live";
    let navigatingFrom: string | null = null;
    let navTimer: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;
    let busySince: number | null = null;
    let delayTimer: ReturnType<typeof setTimeout> | undefined;

    const place = () => {
      const p = pos.current;
      if (el.current && p) el.current.style.transform = `translate(${p.x - 14}px, ${p.y - 14}px)`;
    };
    const update = () => {
      frame = 0;
      // A page change is done once the address changes (Next updates it when the new page is shown).
      if (navigatingFrom !== null && location.href !== navigatingFrom) endNavigation();
      // Pages you've left can stay in the document, hidden, so only count what's on screen.
      // The welcome tour covers the page (and loads behind it), so keep the normal cursor while it's open.
      const tourOpen = [...document.querySelectorAll("[data-tour]")].some((e) => e.checkVisibility());
      const now =
        !tourOpen && (navigatingFrom !== null || [...document.querySelectorAll(BUSY)].some((e) => e.checkVisibility()));
      if (!now) {
        busySince = null;
        clearTimeout(delayTimer);
      } else if (busySince === null) {
        busySince = Date.now();
        delayTimer = setTimeout(schedule, DELAY_MS);
      }
      const waitedLongEnough = busySince !== null && Date.now() - busySince >= DELAY_MS;
      // Until the mouse has moved we don't know where to draw the planet, so keep the real cursor.
      const on = waitedLongEnough && pos.current !== null;
      if (on) root.dataset.busyNow = "";
      else delete root.dataset.busyNow;
      setBusy(on);
      if (on) place();
      if (navigatingFrom !== null) frame = requestAnimationFrame(update);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const endNavigation = () => {
      navigatingFrom = null;
      clearTimeout(navTimer);
    };
    const startNavigation = () => {
      navigatingFrom = location.href;
      clearTimeout(navTimer);
      navTimer = setTimeout(() => {
        endNavigation();
        schedule();
      }, 15_000);
      schedule();
    };
    // Searching: a search box submits as a page change (its results come back as a new address).
    const submit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      const action = form.getAttribute("action");
      // Server-action forms (saving things) have no plain address; they show their own loading state.
      if (!action || action.startsWith("javascript:") || form.method.toLowerCase() !== "get") return;
      const url = new URL(action, location.href);
      url.search = new URLSearchParams(
        [...new FormData(form)].filter((pair): pair is [string, string] => typeof pair[1] === "string"),
      ).toString();
      // Searching for the same thing again doesn't change the address, so there's nothing to wait for.
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search))
        return;
      startNavigation();
    };
    // Clicking a link to another page of the site.
    const click = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return; // same page or #anchor
      startNavigation();
    };
    const move = (e: PointerEvent) => {
      pos.current = { x: e.clientX, y: e.clientY };
      if (root.dataset.busyNow !== undefined) place();
      else if (!pos.current) schedule();
    };
    const firstMove = () => schedule();
    const leave = () => {
      pos.current = null;
      schedule();
    };

    const mo = new MutationObserver(schedule);
    mo.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-busy", "data-loading"],
    });
    document.addEventListener("click", click);
    document.addEventListener("submit", submit);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointermove", firstMove, { once: true, passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("popstate", schedule);
    schedule();
    return () => {
      delete root.dataset.busyCursor;
      delete root.dataset.busyNow;
      cancelAnimationFrame(frame);
      clearTimeout(delayTimer);
      clearTimeout(navTimer);
      mo.disconnect();
      document.removeEventListener("click", click);
      document.removeEventListener("submit", submit);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointermove", firstMove);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("popstate", schedule);
    };
  }, []);

  useEffect(() => {
    const p = pos.current;
    if (busy && el.current && p) el.current.style.transform = `translate(${p.x - 14}px, ${p.y - 14}px)`;
  }, [busy]);

  if (!busy) return null;
  const front = "M28.5 16a12.5 4 0 0 1-25 0";
  const back = "M3.5 16a12.5 4 0 0 1 25 0";
  const ring = (d: string) => (
    <>
      <path d={d} fill="none" stroke="var(--planet-tile)" strokeWidth="4.4" strokeLinecap="round" />
      <path d={d} fill="none" stroke="var(--planet-ring)" strokeWidth="2.2" strokeLinecap="round" opacity="0.45" />
      <path
        className="ring-spin"
        d={d}
        fill="none"
        stroke="var(--planet-ring)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </>
  );
  return (
    <div ref={el} aria-hidden className="pointer-events-none fixed left-0 top-0 z-[100] h-7 w-7">
      <svg viewBox="0 0 32 32" className="h-7 w-7">
        <g transform="rotate(-20 16 16)">
          {ring(back)}
          <circle cx="16" cy="16" r="8.4" fill="var(--planet-tile)" />
          <circle cx="16" cy="16" r="7.5" fill="var(--planet-body)" />
          <path d="M9.2 13.6h13.6M8.6 17.4h14.8" stroke="var(--planet-bands)" strokeWidth="1.3" strokeLinecap="round" />
          {ring(front)}
        </g>
      </svg>
    </div>
  );
}
