"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { finishTutorial } from "./settings/actions";
import { PlanetIcon } from "./icons";

type Step = { title: string; body: React.ReactNode; demo?: React.ReactNode };

const chip = "rounded-md bg-chip px-2 py-0.5 text-xs text-fg-2 ring-1 ring-line";

const STEPS: Step[] = [
  {
    title: "Welcome to Winnow",
    body: (
      <>
        Each day&apos;s astro-ph papers, ranked by what you care about, plus a place to read, annotate, and keep track of
        them. Here&apos;s a one-minute tour.
      </>
    ),
    demo: (
      <div className="relative flex justify-center py-2">
        <span className="absolute left-[30%] top-1 text-accent">✦</span>
        <span className="absolute bottom-2 right-[31%] text-sm text-accent/70">✧</span>
        <span className="absolute right-[36%] top-0 text-xs text-accent/60">·</span>
        <PlanetIcon className="h-20 w-20 drop-shadow-[3px_3px_0_var(--ink)]" />
      </div>
    ),
  },
  {
    title: "1. Tell it what you care about",
    body: (
      <>
        Under <b>Your interests</b> on the feed, pick the astro-ph subfields you follow and add keywords (like
        &ldquo;brown dwarfs&rdquo; or &ldquo;JWST&rdquo;). Papers that mention them, or are by authors you&apos;ve saved, rank
        higher.
      </>
    ),
    demo: (
      <div className="flex flex-wrap gap-1.5">
        <span className="rounded-md bg-accent-soft px-2 py-0.5 text-xs font-bold text-accent">astro-ph.SR</span>
        <span className="rounded-md bg-accent-soft px-2 py-0.5 text-xs font-bold text-accent">astro-ph.EP</span>
        <span className={chip}>brown dwarfs ×</span>
        <span className={chip}>JWST ×</span>
        <span className={chip}>+ add keyword</span>
      </div>
    ),
  },
  {
    title: "2. Fetch papers",
    body: (
      <>
        Choose <b>Today</b>, <b>Last 3 days</b>, or <b>Last week</b> and click <b>Fetch papers</b>. Your <b>Inbox</b> fills
        with that range, most relevant first, with a Top 5 at the top.
      </>
    ),
    demo: (
      <div className="flex items-center gap-2">
        <span className="rounded-md border border-line bg-bg px-3 py-1 text-xs">Last week ▾</span>
        <span className="btn-primary rounded-md px-3 py-1 text-xs font-bold">Fetch papers</span>
      </div>
    ),
  },
  {
    title: "3. Sort through them",
    body: (
      <>
        On each paper: <b>☆</b> to star it, <b>+ To read</b> to save it for later, <b>Mark read</b> when you&apos;re done,
        or skip it. <b>Show figures</b> previews its plots, and any key term is clickable to find more papers about it.
      </>
    ),
    demo: (
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-base text-amber-500">★</span>
        <span className="rounded-md border border-orange-500 px-2 py-0.5 font-bold text-orange-700 dark:text-orange-300">
          + To read
        </span>
        <span className="rounded-md border border-emerald-700 bg-emerald-600 px-2 py-0.5 font-bold text-white">Read ✓</span>
        <span className={chip}>Show figures</span>
      </div>
    ),
  },
  {
    title: "4. Read and annotate",
    body: (
      <>
        Click a title to open the reader. Select text to highlight it in a color or add a comment, drop sticky notes anywhere,
        and click <b className="text-accent">✦ Key term</b> to save a word with its definition from the paper.
      </>
    ),
    demo: (
      <div className="flex items-center gap-1 rounded-lg border border-line bg-surface p-1 text-xs">
        {["#fde68a", "#bbf7d0", "#bfdbfe", "#fbcfe8"].map((c) => (
          <span key={c} className="h-5 w-5 rounded-full border border-black/10" style={{ background: c }} />
        ))}
        <span className="mx-1 h-4 w-px bg-line" />
        <span className="px-1.5">Comment</span>
        <span className="px-1.5">
          <span className="text-accent">✦</span> Key term
        </span>
      </div>
    ),
  },
  {
    title: "5. Your library",
    body: (
      <>
        The top bar: <b>+ Add paper</b> by arXiv link and <b>Search terms</b> (with keywords suggested from your papers);
        then what you&apos;ve collected: <b>My papers</b> (search your papers and notes), <b>Glossary</b> (your saved key
        terms), and <b>★ Saved</b> authors.
      </>
    ),
    demo: (
      <div className="flex flex-wrap gap-3 font-mono text-[11px] text-muted">
        <span>+ Add paper</span>
        <span>Search terms</span>
        <span className="text-faint">|</span>
        <span>My papers</span>
        <span>Glossary</span>
        <span>
          ★ Saved <b className="text-accent">3</b>
        </span>
        <span className="text-faint">|</span>
        <span>Settings</span>
      </div>
    ),
  },
  {
    title: "6. Make it yours",
    body: (
      <>
        In <b>Settings</b>, pick a color theme, light or dark mode, and your highlight colors. You can replay this tour from
        there anytime.
      </>
    ),
  },
];

const noSubscribe = () => () => {};

/** The welcome tour: shown once to new accounts, or again with ?tour=1 (from Settings). */
export function Tutorial({ replay = false }: { replay?: boolean }) {
  const [open, setOpen] = useState(true);
  const [i, setI] = useState(0);
  const router = useRouter();
  // False while hydrating (the server has no document), then true: avoids a hydration mismatch.
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  const close = () => {
    setOpen(false);
    finishTutorial().catch(() => {});
    if (replay) router.replace("/", { scroll: false });
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") setI((n) => Math.min(n + 1, STEPS.length - 1));
      else if (e.key === "ArrowLeft") setI((n) => Math.max(n - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!open || !mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]">
      <div role="dialog" aria-modal aria-label="Welcome tour" className="figure-pop bubble w-full max-w-lg overflow-hidden rounded-2xl border bg-surface">
        <div className="flex items-center justify-between border-b-[1.5px] border-[var(--ink)] bg-accent-solid px-4 py-1.5 font-mono text-[11px] text-on-accent">
          <span>
            ✦ tour · {i + 1}/{STEPS.length}
          </span>
          <button onClick={close} className="rounded px-1.5 hover:bg-black/10" aria-label="Skip the tour">
            skip ×
          </button>
        </div>
        <div className="space-y-4 p-6">
          <h2 className="text-4xl">{step.title}</h2>
          {step.demo && <div className="rounded-xl border border-dashed border-line bg-bg/60 p-4">{step.demo}</div>}
          <p className="text-sm leading-relaxed text-fg-2">{step.body}</p>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-line px-6 py-3">
          <div className="flex gap-1.5" aria-hidden>
            {STEPS.map((_, n) => (
              <button
                key={n}
                onClick={() => setI(n)}
                tabIndex={-1}
                className={`h-2 rounded-full transition-all ${n === i ? "w-5 bg-accent-solid" : "w-2 bg-line hover:bg-muted"}`}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {i > 0 && (
              <button onClick={() => setI(i - 1)} className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-chip">
                Back
              </button>
            )}
            <button
              onClick={() => (last ? close() : setI(i + 1))}
              autoFocus
              className="btn-primary rounded-md px-4 py-1.5 text-sm font-bold"
            >
              {last ? "Start exploring" : i === 0 ? "Show me" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
