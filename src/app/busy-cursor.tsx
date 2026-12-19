"use client";

import { useEffect, useRef, useState } from "react";

const BUSY = '[aria-busy="true"]';

/**
 * While the mouse is over something that's loading (aria-busy), the cursor becomes the Winnow planet
 * with its ring spinning. Browsers only allow still images as cursors, so this hides the real one there
 * (see globals.css) and draws the planet at the mouse instead. Mouse and trackpad only, not touch.
 */
export function BusyCursor() {
  const [show, setShow] = useState(false);
  const el = useRef<HTMLDivElement>(null);
  const pos = useRef({ x: -100, y: -100 });

  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const root = document.documentElement;
    root.dataset.busyCursor = "live";
    const place = () => {
      if (el.current) el.current.style.transform = `translate(${pos.current.x - 14}px, ${pos.current.y - 14}px)`;
    };
    const check = () => {
      const { x, y } = pos.current;
      const over = !!document.elementFromPoint(x, y)?.closest(BUSY);
      setShow(over);
      if (over) place();
    };
    const move = (e: PointerEvent) => {
      pos.current = { x: e.clientX, y: e.clientY };
      if ((e.target as Element | null)?.closest?.(BUSY)) {
        setShow(true);
        place();
      } else setShow(false);
    };
    const leave = () => setShow(false);
    // Loading can start or end while the mouse sits still.
    const mo = new MutationObserver(check);
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["aria-busy"], childList: true });
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", leave);
    return () => {
      delete root.dataset.busyCursor;
      mo.disconnect();
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
    };
  }, []);

  useEffect(() => {
    if (show && el.current) el.current.style.transform = `translate(${pos.current.x - 14}px, ${pos.current.y - 14}px)`;
  }, [show]);

  if (!show) return null;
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
