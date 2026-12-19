"use client";

import { useOptimistic, useTransition } from "react";
import { toggleCategory } from "./actions";

/** The astro-ph subfield buttons. They switch at once; the feed re-ranks in the background. */
export function SubfieldChips({ categories, selected }: { categories: { code: string; label: string }[]; selected: string[] }) {
  const [on, setOn] = useOptimistic(new Set(selected), (prev, code: string) => {
    const next = new Set(prev);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    return next;
  });
  const [pending, startTransition] = useTransition();

  return (
    <ul className="mt-1.5 flex flex-wrap gap-1.5" data-loading={pending || undefined}>
      {categories.map((c) => {
        const active = on.has(c.code);
        return (
          <li key={c.code}>
            <button
              type="button"
              aria-pressed={active}
              onClick={() =>
                startTransition(async () => {
                  setOn(c.code);
                  await toggleCategory(c.code);
                })
              }
              className={`rounded-md border px-3 py-0.5 ${
                active ? "btn-primary border-transparent" : "border-line bg-surface text-fg-2 hover:border-faint"
              }`}
              title={c.code}
            >
              <span className="font-mono text-xs opacity-60">{c.code.replace("astro-ph.", "")}</span> {c.label}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
