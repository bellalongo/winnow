"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { finishTutorial } from "./settings/actions";
import { PlanetIcon, StarIcon } from "./icons";
import { STATUS } from "./status";

type Step = {
  title: string;
  /** One sentence on what this part is for. */
  intro: React.ReactNode;
  /** Short how-tos, shown as a list. */
  points?: React.ReactNode[];
  demo?: React.ReactNode;
};

const chip = "rounded-md bg-chip px-2 py-0.5 text-xs text-fg-2 ring-1 ring-line";
const button = "rounded-md px-2 py-0.5 text-xs font-medium";

const STEPS: Step[] = [
  {
    title: "Welcome to Winnow",
    intro: (
      <>
        Each day&apos;s astro-ph papers, ranked by what you care about, plus a place to read, annotate, and keep track
        of them.
      </>
    ),
    points: [<>This tour takes about a minute.</>, <>Use the arrow keys or the buttons below to move through it.</>],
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
    title: "1. Your interests",
    intro: (
      <>
        Tell Winnow what you follow, under <b>Your interests</b> on the feed.
      </>
    ),
    points: [
      <>
        Pick the astro-ph <b>subfields</b> you read.
      </>,
      <>
        Add <b>keywords</b> like &ldquo;brown dwarfs&rdquo; or &ldquo;JWST&rdquo;.
      </>,
      <>Papers that mention them, or are by authors you follow, rank higher. Changing them re-ranks your feed.</>,
    ],
    demo: (
      <div className="flex flex-wrap gap-1.5">
        <span className="rounded-md bg-accent-soft px-2 py-0.5 text-xs font-bold text-accent">
          SR Solar &amp; Stellar
        </span>
        <span className="rounded-md bg-accent-soft px-2 py-0.5 text-xs font-bold text-accent">
          EP Earth &amp; Planetary
        </span>
        <span className={chip}>brown dwarfs ×</span>
        <span className={chip}>JWST ×</span>
      </div>
    ),
  },
  {
    title: "2. Fetch papers",
    intro: <>Pull in the latest listings.</>,
    points: [
      <>
        Choose <b>Today</b>, <b>Last 3 days</b>, or <b>Last week</b>, then click <b>Fetch papers</b>. Nothing is pulled
        from arXiv or changed in your Inbox until you click it.
      </>,
      <>
        Your <b>Inbox</b> fills with that range, most relevant first, with a Top 5 at the top. Lists show 5 papers at a
        time; <b>Show more</b> loads the next 5.
      </>,
    ],
    demo: (
      <div className="flex items-center gap-2">
        <span className="rounded-md border border-line bg-bg px-3 py-1 text-xs">Last week ▾</span>
        <span className="btn-primary rounded-md px-3 py-1 text-xs font-bold">Fetch papers</span>
      </div>
    ),
  },
  {
    title: "3. Sort through them",
    intro: <>Each paper has buttons to keep track of where you are with it.</>,
    points: [
      <>
        <b>☆ Star</b> the ones worth remembering.
      </>,
      <>
        <b className="text-orange-700 dark:text-orange-300">+ To read</b> saves it for later.
      </>,
      <>
        <b className="text-sky-700 dark:text-sky-300">In progress</b> marks one you&apos;ve started. Opening a paper
        doesn&apos;t set it; you choose.
      </>,
      <>
        <b className="text-emerald-700 dark:text-emerald-300">Mark read</b> when you&apos;re done, or <b>Skip</b> it.
      </>,
      <>Tabs above the feed (To read, In progress, Read, Starred) collect each list.</>,
    ],
    demo: (
      <div className="flex flex-wrap items-center gap-1.5">
        <StarIcon className="h-5 w-5 text-amber-500" filled />
        <span className={`${button} ${STATUS.queuedOff}`}>+ To read</span>
        <span className={`${button} ${STATUS.progressOn}`}>◐ In progress</span>
        <span className={`${button} ${STATUS.off}`}>Mark read</span>
        <span className="px-1 text-xs text-faint">Skip</span>
      </div>
    ),
  },
  {
    title: "4. Read and annotate",
    intro: <>Click a paper&apos;s title to open it in the reader.</>,
    points: [
      <>
        <b>Select text</b> to highlight it in a colour or add a comment. Click a highlight later to recolour or delete
        it.
      </>,
      <>
        <b>Sticky note</b> pins a note anywhere on a page.
      </>,
      <>
        <b className="text-accent">✦ Key term</b> saves a word to your Glossary; write your own definition (and fix its
        name) with Edit.
      </>,
      <>The page counter jumps to any page, and the reader reopens where you left off.</>,
    ],
    demo: (
      <div className="flex w-fit items-center gap-1 rounded-lg border border-line bg-surface p-1 text-xs">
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
    intro: <>The links at the top of the feed hold everything you&apos;ve collected.</>,
    points: [
      <>
        <b>+ Add paper</b> by arXiv link or ID.
      </>,
      <>
        <b>Search terms</b> finds papers about any topic, with suggestions from your papers.
      </>,
      <>
        <b>My papers</b>: your notes, highlights (click to expand), figures, and status filters.
      </>,
      <>
        <b>Glossary</b>: your key terms.
      </>,
      <>
        <b>Authors</b>: authors you follow. Click any author&apos;s name, then <b>☆ Save author</b> to add them.
      </>,
    ],
    demo: (
      <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-muted">
        <span>+ Add paper</span>
        <span>Search terms</span>
        <span>My papers</span>
        <span>Glossary</span>
        <span>Authors</span>
        <span>Settings</span>
      </div>
    ),
  },
  {
    title: "6. Make it yours",
    intro: (
      <>
        Open <b>Settings</b> to change how Winnow looks.
      </>
    ),
    points: [
      <>Pick a colour theme (the planet icon changes with it) and light or dark mode.</>,
      <>Choose your highlight colours.</>,
      <>Replay this tour from there anytime; Winnow&apos;s code is linked at the bottom.</>,
      <>While something loads, your cursor turns into the planet with its ring spinning.</>,
    ],
  },
];

/** Added to the last card when password-reset emails are set up. */
const RESET_POINT = (
  <>
    Forgot your password? <b>Forgot password?</b> on the sign-in page emails you a reset link.
  </>
);

const noSubscribe = () => () => {};

/** The welcome tour: shown once to new accounts, or again with ?tour=1 (from Settings). */
export function Tutorial({ replay = false, canReset = false }: { replay?: boolean; canReset?: boolean }) {
  const steps = canReset
    ? STEPS.map((s, n) => (n === STEPS.length - 1 ? { ...s, points: [...(s.points ?? []), RESET_POINT] } : s))
    : STEPS;
  const [open, setOpen] = useState(true);
  const [i, setI] = useState(0);
  const router = useRouter();
  // False while hydrating (the server has no document), then true: avoids a hydration mismatch.
  const mounted = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
  const step = steps[i];
  const last = i === steps.length - 1;

  const close = () => {
    setOpen(false);
    finishTutorial().catch(() => {});
    if (replay) router.replace("/", { scroll: false });
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") setI((n) => Math.min(n + 1, steps.length - 1));
      else if (e.key === "ArrowLeft") setI((n) => Math.max(n - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!open || !mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal
        aria-label="Welcome tour"
        data-tour
        className="figure-pop bubble w-full max-w-lg overflow-hidden rounded-2xl border bg-surface"
      >
        <div className="flex items-center justify-between border-b-[1.5px] border-[var(--ink)] bg-accent-solid px-4 py-1.5 font-mono text-[11px] text-on-accent">
          <span>
            ✦ tour · {i + 1}/{steps.length}
          </span>
          <button onClick={close} className="rounded px-1.5 hover:bg-black/10" aria-label="Skip the tour">
            skip ×
          </button>
        </div>
        <div className="space-y-4 p-6">
          <h2 className="text-4xl">{step.title}</h2>
          {step.demo && <div className="rounded-xl border border-dashed border-line bg-bg/60 p-4">{step.demo}</div>}
          <div className="space-y-2 text-sm leading-relaxed text-fg-2">
            <p className="text-fg">{step.intro}</p>
            {step.points && (
              <ul className="space-y-1.5">
                {step.points.map((pt, n) => (
                  <li key={n} className="flex gap-2">
                    <span className="mt-[3px] shrink-0 text-[10px] text-accent" aria-hidden>
                      ✦
                    </span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-line px-6 py-3">
          <div className="flex gap-1.5" aria-hidden>
            {steps.map((_, n) => (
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
              <button
                onClick={() => setI(i - 1)}
                className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-chip"
              >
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
