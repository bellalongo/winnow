"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PaperInsights as Insights } from "@/db/schema";
import { pickFigures, type PickedFigure } from "@/lib/figures";
import type { LocalDigest } from "@/lib/local-digest";
import { termHref, type TermKind } from "@/lib/terms";
import { FigureViewer } from "./figure-viewer";
import { MathText } from "./math-text";

type Props = {
  paperId: string;
  initial: Insights | null;
  /** Free digest computed from the abstract; shown until (or instead of) the AI digest. */
  local: LocalDigest;
  /** Load figures automatically when scrolled into view; otherwise show a button. */
  auto: boolean;
  /** Only the figure strip (no key terms, methods, or summary). */
  figuresOnly?: boolean;
};

export function PaperInsights({ paperId, initial, local, auto, figuresOnly = false }: Props) {
  const [data, setData] = useState<Insights | null>(initial);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const load = async () => {
    setState("loading");
    setError(null);
    try {
      const res = await fetch(`/api/papers/${encodeURIComponent(paperId)}/insights`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Couldn't load");
      setData(body);
      setState("idle");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load");
      setState("error");
    }
  };

  // Fetch figures once the card is near the viewport, so we only download what you look at.
  useEffect(() => {
    if (!auto || data || !ref.current) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          io.disconnect();
          load();
        }
      },
      { rootMargin: "400px" },
    );
    io.observe(ref.current);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, data]);

  // The AI digest, when there is one, replaces the free one.
  const ai = data?.summary ? data : null;
  // Otherwise key terms/methods from the full text (once downloaded), else from the abstract.
  const free = data?.textKeywords?.length
    ? { keywords: data.textKeywords, methods: data.textMethods ?? local.methods }
    : local;
  const keywords = ai?.keywords?.length ? ai.keywords : free.keywords;
  const methods = ai?.methods ?? free.methods;
  const software = ai?.methods?.software?.length ? ai.methods.software : (free.methods.software ?? []);
  const picks = data ? pickFigures(data.figures) : [];

  return (
    <div ref={ref} className="space-y-3">
      {/* Methods and most relevant words, above the figures */}
      {!figuresOnly && (
        <div className="space-y-1.5">
          {keywords.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 font-mono text-[11px] font-bold text-accent">Key terms:</span>
              {keywords.map((k) => (
                <Link
                  key={k}
                  href={termHref(k)}
                  title={`Papers in your library about “${k}”`}
                  className="rounded-md bg-chip px-2.5 py-0.5 text-xs text-fg-2 ring-1 ring-line hover:bg-accent-soft hover:text-accent hover:ring-accent-solid/40"
                >
                  {k}
                </Link>
              ))}
            </div>
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
            <MethodRow label="Methods" kind="method" items={methods.approach} emptyText="Not detected" />
            <MethodRow label="ML" kind="ml" items={methods.machineLearning} emptyText="None" />
            <MethodRow
              label="Data"
              kind="data"
              items={methods.data}
              emptyText={ai ? "Theoretical / none named" : "No named survey or telescope"}
            />
            <MethodRow label="Software" kind="software" items={software} emptyText="None named" />
          </dl>
        </div>
      )}

      {/* Figures: first, most referenced, last */}
      {picks.length > 0 ? (
        <div
          className={`grid gap-2 ${picks.length === 1 ? "grid-cols-1" : picks.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}
        >
          {picks.map(({ role, figure }) => (
            <FigureThumb key={figure.id} role={role} figure={figure} />
          ))}
        </div>
      ) : state === "loading" || (auto && !data && state !== "error") ? (
        <FigureSkeleton />
      ) : state === "error" ? (
        <p className="text-xs text-red-600">
          Couldn&apos;t load figures: {error}{" "}
          <button onClick={load} className="underline">
            Retry
          </button>
        </p>
      ) : !data ? (
        <button onClick={load} className="text-xs font-medium text-accent hover:underline">
          Show figures
        </button>
      ) : !data.hasHtml ? (
        <p className="text-[11px] text-muted">No figures: arXiv has no HTML version of this paper.</p>
      ) : null}

      {/* Summary: AI if available, otherwise the abstract's key sentences */}
      {figuresOnly ? null : ai?.summary ? (
        <p className="text-sm leading-relaxed text-fg-2">
          <span className="mr-1.5 font-mono text-[11px] font-bold text-accent">Summary:</span>
          {ai.summary.join(" ")}
        </p>
      ) : (
        local.keySentences.length > 0 && (
          <p className="text-sm leading-relaxed text-fg-2">
            <span className="mr-1.5 font-mono text-[11px] font-bold text-accent">Key points:</span>
            {local.keySentences.join(" ")}
            <span className="ml-1 text-[11px] text-muted" title="Picked from the paper itself, no AI">
              (from the abstract)
            </span>
          </p>
        )
      )}
    </div>
  );
}

function MethodRow({
  label,
  kind,
  items,
  emptyText,
}: {
  label: string;
  kind: TermKind;
  items: string[];
  emptyText: string;
}) {
  return (
    <>
      <dt className="font-mono text-[11px] leading-5 text-muted">{label}</dt>
      <dd className="text-fg-2">
        {items.length ? (
          items.map((item, i) => (
            <span key={item}>
              {i > 0 && <span className="text-faint"> · </span>}
              <Link
                href={termHref(item, kind)}
                className="hover:text-accent hover:underline"
                title={`Papers in your library using ${item}`}
              >
                {item}
              </Link>
            </span>
          ))
        ) : (
          <span className="text-faint">{emptyText}</span>
        )}
      </dd>
    </>
  );
}

function FigureSkeleton() {
  return (
    <div className="grid animate-pulse grid-cols-3 gap-2">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-[9rem] rounded-lg bg-chip sm:h-[17rem]" />
      ))}
    </div>
  );
}

/** arXiv's HTML leaves stray spaces around inline math ("$x$ ," / "$s$ -channel"); tidy them. */
const tidyCaption = (c: string) => c.replace(/\$\s+([,.;:)\]-])/g, "$$$1").replace(/([(\[])\s+\$/g, "$1$$");

/**
 * A figure thumbnail; hovering it opens a large preview with the caption in the middle of the screen.
 * You can move onto the preview to scroll a long caption; it closes when you leave it (or press Esc).
 */
function FigureThumb({ role, figure }: PickedFigure) {
  const [open, setOpen] = useState(false);
  // Clicking opens the zoomable viewer (instead of a new tab).
  const [viewing, setViewing] = useState(false);
  const view = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; // let ⌘-click open a tab
    e.preventDefault();
    clearTimeout(timer.current);
    setOpen(false);
    setViewing(true);
  };
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(true), open ? 0 : 180);
  };
  // A short grace period so you can move the mouse from the thumbnail onto the preview.
  const hide = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), 350);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <a
        href={figure.imageUrl}
        target="_blank"
        rel="noreferrer"
        onClick={view}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        title="Click to zoom"
        className="group block cursor-zoom-in overflow-hidden rounded-lg border-[1.5px] border-line bg-white transition hover:-translate-y-0.5 hover:border-[var(--ink)] hover:shadow-[3px_3px_0_0_var(--ink)]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- arXiv-hosted figures, mix of PNG and SVG */}
        <img
          src={figure.imageUrl}
          alt={`${figure.label}: ${figure.caption.slice(0, 120)}`}
          loading="lazy"
          className="h-28 w-full bg-white object-contain p-1 sm:h-60 sm:p-1.5"
        />
        <div className="border-t border-zinc-100 bg-white px-2 py-1 text-center text-xs font-medium text-zinc-700">
          {figure.label}
        </div>
      </a>
      {open &&
        createPortal(
          <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-6">
            <div
              onMouseEnter={show}
              onMouseLeave={hide}
              className="figure-pop bubble pointer-events-auto flex max-h-[calc(100vh-3rem)] w-[min(880px,94vw)] flex-col overflow-hidden rounded-xl border bg-surface"
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b-[1.5px] border-[var(--ink)] bg-accent-solid px-3 py-1 font-mono text-[11px] text-on-accent">
                <span>
                  ✦ {figure.label} · {role}
                </span>
                <span className="flex items-center gap-3">
                  {figure.refCount ? <span>referenced {figure.refCount}× in the text</span> : null}
                  <button onClick={() => setOpen(false)} aria-label="Close preview" className="hover:opacity-70">
                    ×
                  </button>
                </span>
              </div>
              <a
                href={figure.imageUrl}
                onClick={view}
                title="Click to zoom"
                className="block min-h-0 shrink cursor-zoom-in bg-white"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- arXiv-hosted figures */}
                <img src={figure.imageUrl} alt="" className="mx-auto max-h-[58vh] w-full object-contain p-4" />
              </a>
              {figure.caption && (
                <div className="min-h-0 shrink-0 basis-auto overflow-y-auto overscroll-contain border-t-[1.5px] border-[var(--ink)] px-4 py-3 text-xs leading-relaxed text-fg-2 [max-height:max(6rem,calc(100vh-58vh-7rem))]">
                  <span className="font-bold text-accent">{figure.label}.</span>{" "}
                  <MathText text={tidyCaption(figure.caption)} />
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
      {viewing && (
        <FigureViewer
          figure={figure}
          role={role}
          caption={tidyCaption(figure.caption)}
          onClose={() => setViewing(false)}
        />
      )}
    </>
  );
}
