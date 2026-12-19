"use client";

import { useState, type ReactNode } from "react";

/** A list that shows a few items, then "Show more" reveals the next few. */
export function ShowMore({ items, step = 5, noun = "papers" }: { items: ReactNode[]; step?: number; noun?: string }) {
  const [count, setCount] = useState(step);
  const left = items.length - count;
  return (
    <ol className="space-y-3">
      {items.slice(0, count)}
      {left > 0 && (
        <li>
          <button
            onClick={() => setCount((c) => c + step)}
            className="block w-full rounded-3xl border border-dashed border-line p-4 text-center text-sm text-muted hover:text-fg"
          >
            Show {Math.min(step, left)} more <span className="text-faint">({left} more {noun})</span>
          </button>
        </li>
      )}
    </ol>
  );
}
