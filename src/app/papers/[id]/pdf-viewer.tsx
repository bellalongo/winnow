"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import type { PDFDocumentProxy } from "pdfjs-dist";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { HIGHLIGHT_COLORS, PALETTES, type AnnotationKind, type AnnotationRect, type HighlightColor, type Palette } from "@/db/schema";
import { findDefinition, tidyPdfText, type FoundDefinition } from "@/lib/define";
import { hl, PALETTE_DEFS } from "@/lib/palettes";
import { CommentIcon, StickyIcon } from "../../icons";
import type { AnnotationPatch } from "./actions";
import { LoadingText } from "@/app/dots";

// Must be set in the same module that renders <Document>/<Page> (see react-pdf docs).
pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

export type ViewerAnnotation = {
  id: number;
  kind: AnnotationKind;
  rects: AnnotationRect[];
  color: HighlightColor;
  comment: string | null;
  quote?: string | null;
};

/** A spot in the PDF: a page, and how far down it (0–1). */
export type ReadingPosition = { page: number; offset: number };
export type NewSelection = { rects: AnnotationRect[]; quote: string };

type Props = {
  url: string;
  annotations: ViewerAnnotation[];
  activeId: number | null;
  /** Bumped to scroll to the active annotation even if it's already active. */
  jumpKey: number;
  palette: Palette;
  onPaletteChange: (p: Palette) => void;
  onCreate: (sel: NewSelection, color: HighlightColor, withComment: boolean) => void;
  onCreateSticky: (at: AnnotationRect, color: HighlightColor) => void;
  /** Save the selection as a key term; the definition is looked up in the PDF's text. */
  onSaveTerm: (term: string, definition: Promise<FoundDefinition | null>) => void;
  onPatch: (id: number, changes: AnnotationPatch) => void;
  onDelete: (id: number) => void;
  onActivate: (id: number | null) => void;
  /** Where to open the PDF (your spot from last time). */
  initialPosition: ReadingPosition | null;
  /** Called a moment after you stop scrolling, and when you leave the page. */
  onPositionChange: (pos: ReadingPosition) => void;
};

const MIN_SCALE = 0.5;
const MAX_SCALE = 2.5;

export default function PdfViewer(props: Props) {
  const { url, annotations, activeId, jumpKey, palette, onCreate, onCreateSticky, onSaveTerm, onActivate } = props;
  const pdfDoc = useRef<PDFDocumentProxy | null>(null);
  const pageTexts = useRef<Promise<string[]> | null>(null);
  /** The text of every page, read once from the PDF. */
  const getPageTexts = () =>
    (pageTexts.current ??= (async () => {
      const doc = pdfDoc.current;
      if (!doc) return [];
      const out: string[] = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const content = await (await doc.getPage(i)).getTextContent();
        out.push(tidyPdfText(content.items.map((it) => ("str" in it ? it.str : "")).join(" ")));
      }
      return out;
    })());
  const scrollRef = useRef<HTMLDivElement>(null);
  const [numPages, setNumPages] = useState(0);
  const [containerWidth, setContainerWidth] = useState(800);
  const [scale, setScale] = useState(1);
  /** The page in view (the one crossing a line a third of the way down the pane). */
  const [currentPage, setCurrentPage] = useState(1);
  /** What's typed in the page box, while you're typing in it. */
  const [pageDraft, setPageDraft] = useState<string | null>(null);
  const [pending, setPending] = useState<(NewSelection & { top: number; left: number }) | null>(null);
  /** The highlight you clicked, with where to show its menu (Delete, colours). */
  const [hitMenu, setHitMenu] = useState<{ id: number; top: number; left: number } | null>(null);
  const [placingSticky, setPlacingSticky] = useState(false);
  const [stickyColor, setStickyColor] = useState<HighlightColor>("yellow");
  const slots = PALETTE_DEFS[palette].slots;

  // Fit pages to the pane width (leaving a margin on the right for comment markers).
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setContainerWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // contentRect excludes the scroller's padding, so this is the room between the margins.
  const pageWidth = Math.max(300, (containerWidth - 8) * scale);

  // Track which page is in view as you scroll.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !numPages) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = el.getBoundingClientRect().top + el.clientHeight / 3;
      let page = 1;
      for (const p of el.querySelectorAll<HTMLElement>("[data-page]")) {
        if (p.getBoundingClientRect().top <= line) page = Number(p.dataset.page);
        else break;
      }
      setCurrentPage(page);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [numPages, pageWidth]);

  // Open at your spot from last time, then save your spot as you read.
  const restoring = useRef(props.initialPosition);
  const lastSaved = useRef(props.initialPosition);
  const onPositionChange = useRef(props.onPositionChange);
  useEffect(() => {
    onPositionChange.current = props.onPositionChange;
  });
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !numPages) return;
    const scrollTo = (pos: ReadingPosition) => {
      const pageEl = el.querySelector<HTMLElement>(`[data-page="${Math.min(pos.page, numPages)}"]`);
      if (!pageEl) return;
      el.scrollTop += pageEl.getBoundingClientRect().top - el.getBoundingClientRect().top + pos.offset * pageEl.offsetHeight;
    };
    const where = (): ReadingPosition => {
      const top = el.getBoundingClientRect().top;
      let pos: ReadingPosition = { page: 1, offset: 0 };
      for (const p of el.querySelectorAll<HTMLElement>("[data-page]")) {
        const r = p.getBoundingClientRect();
        if (r.top > top + 1) break;
        pos = { page: Number(p.dataset.page), offset: Math.min(1, Math.max(0, (top - r.top) / r.height)) };
      }
      return pos;
    };
    // Measured while scrolling, since the pages may already be gone when you leave.
    let latest: ReadingPosition | null = null;
    const save = () => {
      const pos = latest;
      if (!pos || restoring.current) return;
      const prev = lastSaved.current;
      if (prev && prev.page === pos.page && Math.abs(prev.offset - pos.offset) < 0.01) return;
      lastSaved.current = pos;
      onPositionChange.current(pos);
    };

    // Pages above your spot may still be resizing as they render, so put you back a few times
    // while the PDF settles; stop as soon as you scroll yourself.
    const target = restoring.current;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const stopRestoring = () => {
      restoring.current = null;
      timers.forEach(clearTimeout);
    };
    if (target) {
      scrollTo(target);
      for (const ms of [150, 400, 900, 1600]) timers.push(setTimeout(() => restoring.current && scrollTo(target), ms));
      timers.push(setTimeout(() => (restoring.current = null), 1700));
    }
    const userScroll = () => restoring.current && stopRestoring();

    let idle: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;
    const onScroll = () => {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          if (!restoring.current) latest = where();
        });
      clearTimeout(idle);
      idle = setTimeout(save, 1000);
    };
    const onHide = () => document.visibilityState === "hidden" && save();
    el.addEventListener("wheel", userScroll, { passive: true });
    el.addEventListener("touchstart", userScroll, { passive: true });
    el.addEventListener("keydown", userScroll);
    el.addEventListener("mousedown", userScroll);
    el.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onHide);
    return () => {
      timers.forEach(clearTimeout);
      clearTimeout(idle);
      if (frame) cancelAnimationFrame(frame);
      el.removeEventListener("wheel", userScroll);
      el.removeEventListener("touchstart", userScroll);
      el.removeEventListener("keydown", userScroll);
      el.removeEventListener("mousedown", userScroll);
      el.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onHide);
      restoring.current = null;
      save(); // leaving the paper (e.g. ← Feed)
    };
  }, [numPages]);

  // Highlights saved before quotes were read with proper spacing ("IaSNe", "compo-nents"):
  // re-read their text from the page once it renders, and save it if only spacing changed.
  const checkedQuotes = useRef(new Set<number>());
  const latestAnnotations = useRef(annotations);
  useEffect(() => {
    latestAnnotations.current = annotations;
  });
  const fixQuotes = (n: number) => {
    const pageEl = scrollRef.current?.querySelector<HTMLElement>(`[data-page="${n}"]`);
    if (!pageEl) return;
    for (const a of latestAnnotations.current) {
      if (a.kind !== "highlight" || !a.quote || checkedQuotes.current.has(a.id) || a.rects[0]?.page !== n) continue;
      if (a.rects.some((r) => r.page !== n)) continue; // spans pages: leave it
      checkedQuotes.current.add(a.id);
      const reread = textInRects(pageEl, a.rects);
      if (reread && reread !== a.quote && sameLetters(reread, a.quote)) props.onPatch(a.id, { quote: reread });
    }
  };

  const goToPage = (n: number) => {
    const page = Math.min(numPages, Math.max(1, Math.round(n)));
    scrollRef.current?.querySelector(`[data-page="${page}"]`)?.scrollIntoView({ block: "start" });
  };

  // Scroll to the active annotation when asked (from the sidebar or a ?a= link).
  useEffect(() => {
    if (activeId == null || !numPages) return;
    const el = scrollRef.current?.querySelector(`[data-highlight-id="${activeId}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [activeId, jumpKey, numPages]);

  // Esc cancels sticky placement.
  useEffect(() => {
    if (!placingSticky) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPlacingSticky(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [placingSticky]);

  const handleMouseUp = useCallback(() => {
    if (placingSticky) return;
    const scroller = scrollRef.current;
    const sel = window.getSelection();
    if (!scroller || !sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!scroller.contains(range.commonAncestorContainer)) return;
    // Only text from the PDF's text layer (not a sticky note's textarea).
    const node = range.commonAncestorContainer;
    const el = node instanceof HTMLElement ? node : node.parentElement;
    if (!el?.closest("[data-page]") || el.closest("[data-interactive]")) return;
    // Snap to whole words: "(Pan-STARR" → "Pan-STARRS".
    snapToWords(range);
    sel.removeAllRanges();
    sel.addRange(range);
    const quote = readableText(range) || range.toString().replace(/\s+/g, " ").trim();
    if (!quote) return;

    const pages = [...scroller.querySelectorAll<HTMLElement>("[data-page]")].map((p) => ({
      page: Number(p.dataset.page),
      box: p.getBoundingClientRect(),
    }));
    const rects: AnnotationRect[] = [];
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const p = pages.find(({ box }) => cx >= box.left && cx <= box.right && cy >= box.top && cy <= box.bottom);
      if (!p) continue;
      rects.push({
        page: p.page,
        x: (r.left - p.box.left) / p.box.width,
        y: (r.top - p.box.top) / p.box.height,
        w: r.width / p.box.width,
        h: r.height / p.box.height,
      });
    }
    const merged = mergeRects(rects);
    if (merged.length === 0) return;

    const last = range.getClientRects()[range.getClientRects().length - 1] ?? range.getBoundingClientRect();
    const host = scroller.getBoundingClientRect();
    setPending({
      rects: merged,
      quote,
      top: last.bottom - host.top + scroller.scrollTop + 6,
      left: Math.min(Math.max(last.left - host.left + scroller.scrollLeft, 8), host.width - 350),
    });
  }, [placingSticky]);

  // Click: place a sticky note (in sticky mode) or open the highlight under the pointer.
  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("[data-interactive]")) return; // markers, sticky notes, toolbars
      if (!window.getSelection()?.isCollapsed) return;
      const pageEl = target.closest<HTMLElement>("[data-page]");
      if (!pageEl) return;
      const box = pageEl.getBoundingClientRect();
      const page = Number(pageEl.dataset.page);
      const x = (e.clientX - box.left) / box.width;
      const y = (e.clientY - box.top) / box.height;
      if (placingSticky) {
        onCreateSticky({ page, x, y, w: 0, h: 0 }, stickyColor);
        setPlacingSticky(false);
        return;
      }
      const hit = annotations.find(
        (a) => a.kind === "highlight" && a.rects.some((r) => r.page === page && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h),
      );
      onActivate(hit?.id ?? null);
      const scroller = scrollRef.current;
      if (hit && scroller) {
        const host = scroller.getBoundingClientRect();
        setHitMenu({
          id: hit.id,
          top: e.clientY - host.top + scroller.scrollTop + 12,
          left: Math.min(Math.max(e.clientX - host.left + scroller.scrollLeft - 20, 8), host.width - 260),
        });
      } else setHitMenu(null);
    },
    [annotations, onActivate, onCreateSticky, placingSticky, stickyColor],
  );

  const saveTerm = () => {
    if (!pending) return;
    const term = trimPunctuation(pending.quote);
    if (!term) return;
    onSaveTerm(term, getPageTexts().then((pages) => findDefinition(term, pages)).catch(() => null));
    window.getSelection()?.removeAllRanges();
    setPending(null);
  };

  const choose = (color: HighlightColor, withComment: boolean) => {
    if (!pending) return;
    onCreate({ rects: pending.rects, quote: pending.quote }, color, withComment);
    window.getSelection()?.removeAllRanges();
    setPending(null);
  };

  return (
    <div className="relative flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface/90 px-3 py-2 text-xs backdrop-blur sm:px-4">
        <span className="flex items-center gap-1 whitespace-nowrap text-muted">
          {numPages ? (
            <label className="flex items-center gap-1" title="Type a page number and press Enter to jump to it">
              Page
              <input
                value={pageDraft ?? String(currentPage)}
                onChange={(e) => setPageDraft(e.target.value.replace(/\D/g, ""))}
                onFocus={(e) => {
                  setPageDraft(String(currentPage));
                  e.currentTarget.select();
                }}
                onBlur={() => setPageDraft(null)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    if (pageDraft) goToPage(Number(pageDraft));
                    e.currentTarget.blur();
                  } else if (e.key === "Escape") e.currentTarget.blur();
                }}
                inputMode="numeric"
                aria-label="Current page"
                className="w-9 rounded-md border border-line bg-surface px-1 py-0.5 text-center tabular-nums text-fg"
              />
              <span className="tabular-nums">of {numPages}</span>
            </label>
          ) : (
            <LoadingText>Loading</LoadingText>
          )}
          {placingSticky ? (
            <span className="whitespace-normal font-medium text-accent">· Click a page to place the note (Esc to cancel)</span>
          ) : (
            <span className="hidden sm:inline">· select text to highlight or comment</span>
          )}
        </span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 whitespace-nowrap">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPlacingSticky((p) => !p)}
              aria-pressed={placingSticky}
              className={`flex items-center gap-1.5 rounded-md px-2 py-1 font-medium ${
                placingSticky ? "btn-primary" : "hover:bg-chip"
              }`}
              title="Add a sticky note anywhere on the page"
            >
              <StickyIcon className="h-4 w-4" fill={hl(stickyColor)} />
              Sticky note
            </button>
            <span className="flex gap-0.5">
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setStickyColor(c)}
                  className={`h-3.5 w-3.5 rounded-full border border-black/10 ${c === stickyColor ? "ring-2 ring-accent-solid ring-offset-1 ring-offset-surface" : ""}`}
                  style={{ background: hl(c) }}
                  title={`Sticky note color: ${slots[c].name}`}
                  aria-label={`Sticky note color: ${slots[c].name}`}
                />
              ))}
            </span>
          </div>
          <label className="flex items-center gap-1.5 text-muted" title="Colors used for highlights, comments, and sticky notes">
            Palette
            <select
              value={palette}
              onChange={(e) => props.onPaletteChange(e.target.value as Palette)}
              className="rounded-md border border-line bg-surface px-2 py-0.5 text-fg"
            >
              {PALETTES.map((p) => (
                <option key={p} value={p}>
                  {PALETTE_DEFS[p].label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-1">
            <ZoomButton onClick={() => setScale((s) => Math.max(MIN_SCALE, +(s - 0.1).toFixed(2)))} label="Zoom out">
              −
            </ZoomButton>
            <button onClick={() => setScale(1)} className="w-12 rounded-md px-1 py-0.5 tabular-nums hover:bg-chip" title="Fit width">
              {Math.round(scale * 100)}%
            </button>
            <ZoomButton onClick={() => setScale((s) => Math.min(MAX_SCALE, +(s + 0.1).toFixed(2)))} label="Zoom in">
              +
            </ZoomButton>
          </div>
        </div>
      </div>

      <div
        ref={scrollRef}
        onMouseUp={handleMouseUp}
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).closest("[data-interactive]")) return;
          setPending(null);
          setHitMenu(null);
        }}
        onKeyDown={(e) => e.key === "Escape" && setHitMenu(null)}
        onClick={handleClick}
        // Extra right padding: the margin where comment markers sit.
        className={`relative flex-1 overflow-auto bg-panel py-3 pl-2 pr-8 sm:py-6 sm:pl-6 sm:pr-12 ${placingSticky ? "[&_[data-page]]:cursor-crosshair" : ""}`}
      >
        <Document
          file={url}
          onLoadSuccess={(doc) => {
            pdfDoc.current = doc;
            pageTexts.current = null;
            setNumPages(doc.numPages);
          }}
          suspense={false}
          loading={<p className="p-8 text-center text-sm text-muted"><LoadingText>Loading PDF from arXiv</LoadingText></p>}
          error={<p className="p-8 text-center text-sm text-red-600">Couldn&apos;t load the PDF. Try the arXiv link instead.</p>}
          className="flex flex-col items-center gap-4"
        >
          {Array.from({ length: numPages }, (_, i) => i + 1).map((n) => (
            <div
              key={n}
              data-page={n}
              className="relative bg-white shadow-md"
              // --page-w lets sticky notes size themselves as a fraction of the page.
              style={{ width: pageWidth, ["--page-w" as string]: `${pageWidth}px` }}
            >
              <Page
                pageNumber={n}
                width={pageWidth}
                suspense={false}
                loading={<div style={{ height: pageWidth * 1.3 }} />}
                onRenderTextLayerSuccess={() => fixQuotes(n)}
              />
              {/* Highlights sit above the canvas but don't block text selection. */}
              <div className="pointer-events-none absolute inset-0 z-[3]">
                {annotations
                  .filter((a) => a.kind === "highlight")
                  .flatMap((a) =>
                    a.rects
                      .filter((r) => r.page === n)
                      .map((r, i) => (
                        <div
                          key={`${a.id}-${i}`}
                          data-highlight-id={i === 0 ? a.id : undefined}
                          className="absolute rounded-[2px] mix-blend-multiply"
                          style={{
                            left: `${r.x * 100}%`,
                            top: `${r.y * 100}%`,
                            width: `${r.w * 100}%`,
                            height: `${r.h * 100}%`,
                            background: hl(a.color, 0.55),
                            outline: a.id === activeId ? `2px solid ${hl(a.color)}` : undefined,
                            outlineOffset: 1,
                          }}
                        />
                      )),
                  )}
              </div>

              {/* Comment markers live in the margin beside the line, so they never cover the text. */}
              {annotations
                .filter((a) => a.kind === "highlight" && a.comment && a.rects[0]?.page === n)
                .map((a) => (
                  <button
                    key={`c-${a.id}`}
                    data-interactive
                    data-comment-marker={a.id}
                    onClick={() => onActivate(a.id)}
                    className={`absolute z-[4] flex h-6 w-6 items-center justify-center rounded-full border bg-white text-zinc-700 shadow-sm transition hover:scale-110 ${
                      a.id === activeId ? "border-zinc-700" : "border-zinc-300"
                    }`}
                    style={{ left: "calc(100% + 8px)", top: `calc(${a.rects[0].y * 100}% - 4px)` }}
                    title={a.comment ?? ""}
                    aria-label="Open comment"
                  >
                    <CommentIcon className="h-4 w-4" fill={hl(a.color)} />
                  </button>
                ))}

              {annotations
                .filter((a) => a.kind === "sticky" && a.rects[0]?.page === n)
                .map((a) => (
                  <StickyNote
                    key={`s-${a.id}`}
                    note={a}
                    open={a.id === activeId}
                    palette={palette}
                    onOpen={() => onActivate(a.id === activeId ? null : a.id)}
                    onPatch={(c) => props.onPatch(a.id, c)}
                    onDelete={() => props.onDelete(a.id)}
                  />
                ))}
            </div>
          ))}
        </Document>

        {pending && (
          <div
            data-interactive
            className="absolute z-20 flex items-center gap-1 rounded-lg border border-line bg-surface p-1 shadow-lg"
            style={{ top: pending.top, left: pending.left }}
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c}
                onClick={() => choose(c, false)}
                className="h-6 w-6 rounded-full border border-black/10 transition hover:scale-110"
                style={{ background: hl(c) }}
                title={`Highlight: ${slots[c].name}`}
                aria-label={`Highlight ${slots[c].name}`}
              />
            ))}
            <span className="mx-1 h-5 w-px bg-line" />
            <button onClick={() => choose("yellow", true)} className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium hover:bg-chip">
              <CommentIcon className="h-4 w-4" fill={hl("yellow", 0.6)} />
              Comment
            </button>
            {pending.quote.length <= 120 && (
              <button
                onClick={saveTerm}
                className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium hover:bg-chip"
                title="Save as a key term, with its definition from this paper"
              >
                <span className="text-accent">✦</span> Key term
              </button>
            )}
          </div>
        )}

        {hitMenu && annotations.some((a) => a.id === hitMenu.id) && (
          <div
            data-interactive
            className="absolute z-20 flex items-center gap-1 rounded-lg border border-line bg-surface p-1 shadow-lg"
            style={{ top: hitMenu.top, left: hitMenu.left }}
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {HIGHLIGHT_COLORS.map((c) => {
              const current = annotations.find((a) => a.id === hitMenu.id)?.color === c;
              return (
                <button
                  key={c}
                  onClick={() => props.onPatch(hitMenu.id, { color: c })}
                  className={`h-6 w-6 rounded-full border transition hover:scale-110 ${current ? "border-transparent ring-2 ring-fg" : "border-black/10"}`}
                  style={{ background: hl(c) }}
                  title={`Change to ${slots[c].name}`}
                  aria-label={`Change to ${slots[c].name}`}
                  aria-pressed={current}
                />
              );
            })}
            <span className="mx-1 h-5 w-px bg-line" />
            <button
              onClick={() => {
                props.onDelete(hitMenu.id);
                setHitMenu(null);
              }}
              className="rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
            >
              {annotations.find((a) => a.id === hitMenu.id)?.comment?.trim() ? "Delete highlight and comment" : "Delete highlight"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** A note pinned to a spot on the page: a small icon you can drag, which opens into an editable card. */
function StickyNote({
  note,
  open,
  palette,
  onOpen,
  onPatch,
  onDelete,
}: {
  note: ViewerAnnotation;
  open: boolean;
  palette: Palette;
  onOpen: () => void;
  onPatch: (c: AnnotationPatch) => void;
  onDelete: () => void;
}) {
  const at = note.rects[0];
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState(note.comment ?? "");
  const start = useRef<{ px: number; py: number; moved: boolean } | null>(null);
  const pos = drag ?? at;
  const slots = PALETTE_DEFS[palette].slots;

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { px: e.clientX, py: e.clientY, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const s = start.current;
    if (!s) return;
    if (!s.moved && Math.hypot(e.clientX - s.px, e.clientY - s.py) < 4) return;
    s.moved = true;
    const page = e.currentTarget.closest<HTMLElement>("[data-page]")!.getBoundingClientRect();
    setDrag({
      x: Math.min(0.98, Math.max(0.01, (e.clientX - page.left) / page.width)),
      y: Math.min(0.99, Math.max(0.01, (e.clientY - page.top) / page.height)),
    });
  };
  const onPointerUp = () => {
    const s = start.current;
    start.current = null;
    if (s?.moved && drag) {
      onPatch({ rects: [{ ...at, x: drag.x, y: drag.y }] });
      setDrag(null);
    } else {
      onOpen();
    }
  };
  const save = () => {
    if ((note.comment ?? "") !== draft.trim()) onPatch({ comment: draft.trim() || null });
  };
  const leftSide = pos.x > 0.6; // near the right edge, open the card to the left

  // Resizable card: save its width (as a fraction of the page) when you stop dragging the corner.
  const cardRef = useRef<HTMLDivElement>(null);
  const savedW = at.w;
  useEffect(() => {
    const el = cardRef.current;
    if (!open || !el) return;
    let timer: ReturnType<typeof setTimeout>;
    const ro = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const page = el.closest<HTMLElement>("[data-page]")?.getBoundingClientRect();
        if (!page) return;
        const w = +(el.offsetWidth / page.width).toFixed(4);
        if (Math.abs(w - savedW) * page.width > 3 && (savedW > 0 || Math.abs(el.offsetWidth - 240) > 3)) {
          onPatch({ rects: [{ ...at, w }] });
        }
      }, 400);
    });
    ro.observe(el);
    return () => {
      clearTimeout(timer);
      ro.disconnect();
    };
  }, [open, savedW, at, onPatch]);

  return (
    <div
      data-interactive
      data-highlight-id={note.id}
      className="absolute z-[5]"
      style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%` }}
      onMouseUp={(e) => e.stopPropagation()}
    >
      <button
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        className={`block -translate-x-1/2 -translate-y-1/2 touch-none rounded-md bg-white/90 p-0.5 text-zinc-700 shadow ring-1 transition hover:scale-110 ${
          open ? "ring-zinc-700" : "ring-zinc-300"
        } ${drag ? "cursor-grabbing" : "cursor-grab"}`}
        title={note.comment ? `${note.comment}\n\n(drag to move)` : "Sticky note (drag to move)"}
        aria-label="Sticky note"
      >
        <StickyIcon className="h-5 w-5" fill={hl(note.color)} />
      </button>
      {open && (
        <div
          ref={cardRef}
          className={`absolute top-3 min-w-40 max-w-[36rem] resize-x overflow-hidden rounded-2xl p-3 text-sm text-zinc-900 shadow-xl ring-1 ring-black/10 ${leftSide ? "right-3" : "left-3"}`}
          style={{ background: hl(note.color), width: at.w > 0 ? `calc(var(--page-w) * ${at.w})` : 240 }}
          title="Drag the bottom-right corner to resize"
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <textarea
            autoFocus={!note.comment}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && e.currentTarget.blur()}
            rows={4}
            placeholder="Write a note… (⌘↵ to save)"
            className="block w-full resize-y bg-transparent text-sm leading-snug placeholder:text-zinc-600 focus:outline-none"
          />
          <div className="mt-1 flex items-center gap-1 text-xs">
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c}
                onClick={() => onPatch({ color: c })}
                className={`h-3.5 w-3.5 rounded-full border border-black/20 ${c === note.color ? "ring-1 ring-zinc-800" : ""}`}
                style={{ background: hl(c) }}
                title={slots[c].name}
                aria-label={`Color: ${slots[c].name}`}
              />
            ))}
            <button onClick={onDelete} className="ml-auto text-zinc-700 hover:text-red-700">
              Delete
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ZoomButton({ onClick, label, children }: { onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className="h-6 w-6 rounded text-base leading-none hover:bg-chip">
      {children}
    </button>
  );
}

/** pdf.js text spans overlap and split words; merge rects on the same line that touch. */
function mergeRects(rects: AnnotationRect[]): AnnotationRect[] {
  const sorted = [...rects].sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
  const out: AnnotationRect[] = [];
  for (const r of sorted) {
    const prev = out[out.length - 1];
    const sameLine =
      prev && prev.page === r.page && Math.abs(prev.y + prev.h / 2 - (r.y + r.h / 2)) < Math.min(prev.h, r.h) * 0.6;
    if (sameLine && r.x <= prev.x + prev.w + 0.01) {
      const right = Math.max(prev.x + prev.w, r.x + r.w);
      const top = Math.min(prev.y, r.y);
      const bottom = Math.max(prev.y + prev.h, r.y + r.h);
      prev.w = right - prev.x;
      prev.y = top;
      prev.h = bottom - top;
    } else {
      out.push({ ...r });
    }
  }
  return out;
}

// ---------- snapping a selection to whole words ----------

const WORD = /[\p{L}\p{N}]/u;
/** Joiners that belong inside a word: Pan-STARRS, Wolf–Rayet, Kepler's, 3.5. */
const JOINER = /[-‐‑–'’.]/;

function isWordAt(text: string, i: number): boolean {
  const c = text[i];
  if (c === undefined) return false;
  if (WORD.test(c)) return true;
  return JOINER.test(c) && WORD.test(text[i - 1] ?? "") && WORD.test(text[i + 1] ?? "");
}

/**
 * Grow the selection to the edges of the words it touches, then drop brackets, commas and other
 * punctuation from its ends. Works inside the text node at each end of the selection.
 */
function snapToWords(range: Range) {
  const { startContainer: sc, endContainer: ec } = range;
  let start = range.startOffset;
  let end = range.endOffset;
  if (sc.nodeType === Node.TEXT_NODE) {
    const t = sc.textContent ?? "";
    while (start > 0 && isWordAt(t, start - 1) && isWordAt(t, start)) start--; // grow left inside a word
    const limit = sc === ec ? end : t.length;
    while (start < limit && !isWordAt(t, start)) start++; // skip leading "(", spaces
    range.setStart(sc, start);
  }
  if (ec.nodeType === Node.TEXT_NODE) {
    const t = ec.textContent ?? "";
    end = sc === ec ? Math.max(end, start) : end;
    while (end < t.length && isWordAt(t, end) && isWordAt(t, end - 1)) end++; // grow right inside a word
    const floor = sc === ec ? start : 0;
    while (end > floor && !isWordAt(t, end - 1)) end--; // drop trailing ")", ",", "."
    range.setEnd(ec, end);
  }
}

/** A key term without brackets or punctuation at its ends. */
function trimPunctuation(text: string) {
  return text.replace(/^[^\p{L}\p{N}]+/u, "").replace(/[^\p{L}\p{N}+]+$/u, "").trim();
}

// ---------------------------------------------------------------------------
// Reading text from the PDF's text layer the way it reads on the page. The text layer is a set of
// positioned pieces (often a word or a line each), so plain copying glues words together ("IaSNe")
// and keeps line-break hyphens ("compo-nents").
// ---------------------------------------------------------------------------

type Piece = { text: string; box: DOMRect };

/** Join pieces of text: a space where the PDF leaves a gap or starts a new line; a hyphen that only
 * splits a word across lines is dropped ("compo-" + "nents" → "components"). */
function joinPieces(pieces: Piece[]) {
  let out = "";
  let prev: DOMRect | null = null;
  for (const { text, box } of pieces) {
    if (!text) continue;
    if (prev && out) {
      const h = Math.min(prev.height, box.height) || 1;
      const spaced = /\s$/.test(out) || /^\s/.test(text);
      const newLine = box.top > prev.top + prev.height * 0.6 || box.bottom < prev.top + prev.height * 0.4 || box.left < prev.left - h;
      if (newLine) {
        if (/\p{L}[-‐\u00AD]$/u.test(out) && /^\p{Ll}/u.test(text)) out = out.slice(0, -1);
        else if (!spaced) out += " ";
      } else if (!spaced && box.left - prev.right > h * 0.12) out += " ";
    }
    out += text;
    prev = box;
  }
  return out.replace(/\u00AD/g, "").replace(/\s+/g, " ").trim();
}

const textNodesIn = (root: Node) => {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if ((n as Text).parentElement?.closest(".textLayer")) nodes.push(n as Text);
  }
  return nodes;
};

/** The text of a selection, as it reads. */
function readableText(range: Range) {
  const root = range.commonAncestorContainer;
  const nodes = root.nodeType === Node.TEXT_NODE ? [root as Text] : textNodesIn(root);
  const pieces: Piece[] = [];
  for (const n of nodes) {
    if (!range.intersectsNode(n) || !n.parentElement) continue;
    const start = n === range.startContainer ? range.startOffset : 0;
    const end = n === range.endContainer ? range.endOffset : n.data.length;
    pieces.push({ text: n.data.slice(start, end), box: n.parentElement.getBoundingClientRect() });
  }
  return joinPieces(pieces);
}

/** The text under a saved highlight's boxes on a rendered page. */
function textInRects(pageEl: HTMLElement, rects: AnnotationRect[]) {
  const page = pageEl.getBoundingClientRect();
  const boxes = rects.map((r) => ({
    left: page.left + r.x * page.width,
    top: page.top + r.y * page.height,
    right: page.left + (r.x + r.w) * page.width,
    bottom: page.top + (r.y + r.h) * page.height,
  }));
  const inside = (x: number, y: number) => boxes.some((b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom);
  const overlaps = (r: DOMRect) => boxes.some((b) => r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top);
  const layer = pageEl.querySelector(".textLayer");
  if (!layer) return "";
  const pieces: Piece[] = [];
  const range = document.createRange();
  for (const n of textNodesIn(layer)) {
    const box = n.parentElement!.getBoundingClientRect();
    if (!overlaps(box)) continue;
    let text = "";
    for (let i = 0; i < n.data.length; i++) {
      range.setStart(n, i);
      range.setEnd(n, i + 1);
      const c = range.getBoundingClientRect();
      if (c.width > 0 && inside(c.left + c.width / 2, c.top + c.height / 2)) text += n.data[i];
      else if (text && /\s/.test(n.data[i])) text += " ";
    }
    if (text.trim()) pieces.push({ text, box });
  }
  return joinPieces(pieces);
}

const sameLetters = (a: string, b: string) =>
  a.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "") === b.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
