"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { HIGHLIGHT_COLORS, type Annotation, type AnnotationRect, type HighlightColor, type Palette, type SavedTerm } from "@/db/schema";
import { cleanContext, SOURCE_LABEL, type FoundDefinition } from "@/lib/define";
import { hl, PALETTE_DEFS } from "@/lib/palettes";
import { toggleAuthorFlag } from "../../actions";
import { applyAppearance } from "../../appearance";
import { CommentIcon, StickyIcon } from "../../icons";
import { saveAppearance } from "../../settings/actions";
import {
  createAnnotation,
  deleteAnnotation,
  deleteTerm,
  savePaperNote,
  saveTerm,
  updateAnnotation,
  updateTerm,
  saveReadingPosition,
  type AnnotationPatch,
} from "./actions";
import type { NewSelection, ReadingPosition } from "./pdf-viewer";
import { BADGE_TONES, type BadgeTone } from "../../status";
import { MathText } from "../../math-text";
import { ToggleButton } from "../../toggle-button";
import { LoadingText } from "@/app/dots";

// pdf.js needs the browser, so skip server rendering for the viewer.
const PdfViewer = dynamic(() => import("./pdf-viewer"), {
  ssr: false,
  loading: () => <p className="p-8 text-center text-sm text-muted"><LoadingText>Loading viewer</LoadingText></p>,
});

/** One author of this paper and the other papers by them you've interacted with. */
export type AuthorConnection = {
  id: number;
  name: string;
  flagged: boolean;
  papers: {
    id: string;
    title: string;
    publishedAt: Date;
    read: boolean;
    starred: boolean;
    queued: boolean;
    inProgress: boolean;
    annotations: number;
    hasNote: boolean;
  }[];
};

type Props = {
  paperId: string;
  pdfUrl: string;
  initialAnnotations: Annotation[];
  initialNote: string;
  initialActiveId: number | null;
  palette: Palette;
  authors: AuthorConnection[];
  initialTerms: SavedTerm[];
  /** Where you were last time you read this PDF. */
  initialPosition: ReadingPosition | null;
};

export function Reader({
  paperId,
  pdfUrl,
  initialAnnotations,
  initialNote,
  initialActiveId,
  palette: initialPalette,
  authors,
  initialTerms,
  initialPosition,
}: Props) {
  const [annotations, setAnnotations] = useState(initialAnnotations);
  const [activeId, setActiveId] = useState<number | null>(initialActiveId);
  const [jumpKey, setJumpKey] = useState(0);
  const [focusCommentId, setFocusCommentId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [palette, setPalette] = useState(initialPalette);
  const [tab, setTab] = useState<"notes" | "terms" | "authors">("notes");
  const [terms, setTerms] = useState(initialTerms);
  const [findingTerm, setFindingTerm] = useState<string | null>(null);
  /** A term you just saved: its definition box opens so you can type one. */
  const [newTermId, setNewTermId] = useState<number | null>(null);

  const handleSaveTerm = useCallback(
    async (term: string, definition: Promise<FoundDefinition | null>) => {
      setTab("terms");
      setFindingTerm(term);
      setError(null);
      try {
        const found = await definition;
        const row = await saveTerm({ paperId, term, found });
        setTerms((prev) => [row, ...prev.filter((t) => t.id !== row.id)]);
        if (!row.definition) setNewTermId(row.id);
      } catch {
        setError("Couldn't save that term. Are you still signed in?");
      } finally {
        setFindingTerm(null);
      }
    },
    [paperId],
  );

  const sorted = useMemo(
    () => [...annotations].sort((a, b) => a.page - b.page || (a.rects[0]?.y ?? 0) - (b.rects[0]?.y ?? 0)),
    [annotations],
  );

  const changePalette = (p: Palette) => {
    setPalette(p);
    applyAppearance({ palette: p });
    saveAppearance({ palette: p });
  };

  const create = useCallback(
    async (input: { rects: AnnotationRect[]; quote: string; color: HighlightColor; kind: "highlight" | "sticky" }) => {
      setError(null);
      try {
        const row = await createAnnotation({ paperId, ...input });
        setAnnotations((prev) => [...prev, row]);
        setActiveId(row.id);
        return row;
      } catch {
        setError("Couldn't save that. Are you still signed in?");
      }
    },
    [paperId],
  );

  const handleCreate = useCallback(
    async (sel: NewSelection, color: HighlightColor, withComment: boolean) => {
      const row = await create({ ...sel, color, kind: "highlight" });
      if (row && withComment) setFocusCommentId(row.id);
    },
    [create],
  );

  const handleCreateSticky = useCallback(
    (at: AnnotationRect, color: HighlightColor) => create({ rects: [at], quote: "", color, kind: "sticky" }),
    [create],
  );

  const patch = useCallback(async (id: number, changes: AnnotationPatch) => {
    setAnnotations((prev) => prev.map((a) => (a.id === id ? { ...a, ...changes, page: changes.rects?.[0]?.page ?? a.page } : a)));
    const row = await updateAnnotation(id, changes);
    if (!row) setError("Couldn't save that change.");
  }, []);

  const remove = useCallback(async (id: number) => {
    setAnnotations((prev) => prev.filter((a) => a.id !== id));
    setActiveId((cur) => (cur === id ? null : cur));
    await deleteAnnotation(id);
  }, []);

  const jumpTo = (id: number) => {
    setActiveId(id);
    setJumpKey((k) => k + 1);
  };

  const linked = authors.filter((a) => a.papers.length > 0).length;

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[minmax(0,1fr)]">
      <div className="min-h-[70vh] lg:min-h-0">
        <PdfViewer
          url={pdfUrl}
          annotations={annotations}
          activeId={activeId}
          jumpKey={jumpKey}
          palette={palette}
          onPaletteChange={changePalette}
          onCreate={handleCreate}
          onCreateSticky={handleCreateSticky}
          onSaveTerm={handleSaveTerm}
          onPatch={patch}
          onDelete={remove}
          onActivate={setActiveId}
          // A link to a highlight (?a=) wins over your saved spot.
          initialPosition={initialActiveId == null ? initialPosition : null}
          onPositionChange={(pos) => saveReadingPosition(paperId, pos.page, pos.offset).catch(() => {})}
        />
      </div>

      {/* Under the PDF (phones, narrow windows) the sidebar keeps a steady height, so switching tabs
          doesn't shrink the page and make it jump. */}
      <aside className="flex min-h-[75vh] flex-col border-l border-line bg-surface lg:min-h-0">
        <nav className="flex border-b border-line text-sm">
          <TabButton active={tab === "notes"} onClick={() => setTab("notes")}>
            Annotations <span className="text-faint">{annotations.length}</span>
          </TabButton>
          <TabButton active={tab === "terms"} onClick={() => setTab("terms")}>
            Key terms <span className="text-faint">{terms.length}</span>
          </TabButton>
          <TabButton active={tab === "authors"} onClick={() => setTab("authors")}>
            Authors <span className="text-faint">{linked > 0 ? `${linked} known` : authors.length}</span>
          </TabButton>
        </nav>

        {tab === "notes" ? (
          <>
            <NotesBox paperId={paperId} initial={initialNote} />
            <div className="flex items-baseline justify-between border-t border-line px-4 pb-2 pt-4">
              <h2 className="font-mono text-xs font-bold">Highlights, comments &amp; sticky notes</h2>
            </div>
            {error && <p className="px-4 pb-2 text-xs text-red-600">{error}</p>}
            <ul className="min-h-0 flex-1 space-y-2 overflow-auto px-4 pb-6">
              {sorted.length === 0 && (
                <li className="rounded-lg border border-dashed border-line p-4 text-center text-xs text-muted">
                  Select text in the PDF to highlight it or comment, or use “Sticky note” to pin a note anywhere. Everything is
                  saved to your account.
                </li>
              )}
              {sorted.map((a) => (
                <AnnotationItem
                  key={a.id}
                  annotation={a}
                  palette={palette}
                  active={a.id === activeId}
                  autoFocus={a.id === focusCommentId}
                  onJump={() => jumpTo(a.id)}
                  onPatch={(c) => patch(a.id, c)}
                  onDelete={() => remove(a.id)}
                />
              ))}
            </ul>
          </>
        ) : tab === "terms" ? (
          <TermsPanel
            terms={terms}
            newTermId={newTermId}
            finding={findingTerm}
            error={error}
            onUpdate={async (id, edit) => {
              const name = edit.term.replace(/\s+/g, " ").trim();
              setTerms((prev) =>
                prev.map((t) =>
                  t.id === id ? { ...t, term: name || t.term, definition: edit.definition.trim() || null, source: "you" } : t,
                ),
              );
              if (!(await updateTerm(id, edit))) setError("Couldn't save that change.");
            }}
            onDelete={async (id) => {
              setTerms((prev) => prev.filter((t) => t.id !== id));
              await deleteTerm(id);
            }}
          />
        ) : (
          <AuthorsPanel authors={authors} />
        )}
      </aside>
    </div>
  );
}

/** Key terms saved from this paper, with their definitions (editable). */
function TermsPanel({
  terms,
  newTermId,
  finding,
  error,
  onUpdate,
  onDelete,
}: {
  terms: SavedTerm[];
  newTermId: number | null;
  finding: string | null;
  error: string | null;
  onUpdate: (id: number, edit: { term: string; definition: string }) => void;
  onDelete: (id: number) => void;
}) {
  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-auto p-4 text-sm">
      <div className="flex items-baseline justify-between">
        <h2 className="font-mono text-xs font-bold">Key terms from this paper</h2>
        <Link href="/glossary" className="text-xs text-accent hover:underline">
          Glossary →
        </Link>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      {finding && (
        <p className="rounded-lg border border-line bg-panel p-3 text-xs text-muted">
          Saving <b className="text-fg">{finding}</b>…
        </p>
      )}
      {terms.length === 0 && !finding && (
        <p className="rounded-lg border border-dashed border-line p-4 text-center text-xs text-muted">
          Select a word or phrase in the PDF and click <b className="text-accent">✦ Key term</b> to save it and write your own
          definition.
        </p>
      )}
      <ul className="space-y-2">
        {terms.map((t) => (
          <TermItem
            key={t.id}
            term={t}
            startEditing={t.id === newTermId && !t.definition}
            onUpdate={(d) => onUpdate(t.id, d)}
            onDelete={() => onDelete(t.id)}
          />
        ))}
      </ul>
    </div>
  );
}

function TermItem({
  term: t,
  startEditing,
  onUpdate,
  onDelete,
}: {
  term: SavedTerm;
  startEditing: boolean;
  onUpdate: (edit: { term: string; definition: string }) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(startEditing);
  const [draft, setDraft] = useState(t.definition ?? "");
  const [name, setName] = useState(t.term);
  const goToPage = () =>
    document.querySelector(`[data-page="${t.page}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  return (
    <li className="rounded-lg border border-line bg-panel p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-bold text-accent">{t.term}</span>
        <span className="flex shrink-0 gap-2 text-[11px] text-muted">
          <button
            onClick={() => {
              setDraft(t.definition ?? "");
              setName(t.term);
              setEditing((e) => !e);
            }}
            className="hover:text-fg hover:underline"
          >
            {editing ? "Cancel" : "Edit"}
          </button>
          <button onClick={onDelete} className="hover:text-red-600 hover:underline">
            Delete
          </button>
        </span>
      </div>
      {t.expansion && <p className="text-xs text-fg-2">stands for <b>{t.expansion}</b></p>}
      {editing ? (
        <div className="mt-2 space-y-1.5">
          <label className="block text-[11px] text-muted">
            Term
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={200}
              className="mt-0.5 block w-full rounded-md border border-line bg-bg px-2 py-1 text-xs font-bold text-accent"
            />
          </label>
          <span className="block text-[11px] text-muted">Definition</span>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
            autoFocus
            className="w-full rounded-md border border-line bg-bg p-2 text-xs leading-relaxed"
            placeholder={`What does “${t.term}” mean?`}
          />
          <button
            onClick={() => {
              onUpdate({ term: name.trim() ? name : t.term, definition: draft });
              setEditing(false);
            }}
            className="btn-primary rounded-md px-3 py-1 text-xs font-bold"
          >
            Save
          </button>
        </div>
      ) : t.definition ? (
        <div className="mt-1.5">
          <p className="text-xs leading-relaxed text-fg">{t.definition}</p>
          {t.source && t.source !== "you" && <p className="mt-0.5 text-[10px] text-muted">{SOURCE_LABEL[t.source]}</p>}
        </div>
      ) : (
        !t.expansion && (
          <p className="mt-1 text-xs italic text-muted">No definition yet. Click Edit to write one.</p>
        )
      )}
      {t.context && (
        <details className="mt-2 text-[11px] text-muted">
          <summary className="cursor-pointer hover:text-fg">How the paper uses it{t.page ? `, p. ${t.page}` : ""}</summary>
          <p className="mt-1 leading-relaxed">“{cleanContext(t.context)}”</p>
          {t.page && (
            <button onClick={goToPage} className="mt-1 hover:text-fg hover:underline">
              Go to page {t.page} →
            </button>
          )}
        </details>
      )}
    </li>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`-mb-px flex-1 whitespace-nowrap border-b-2 px-2 py-2.5 text-xs sm:text-[13px] ${active ? "border-accent-solid font-medium text-fg" : "border-transparent text-muted hover:text-fg"}`}
    >
      {children}
    </button>
  );
}

function AuthorsPanel({ authors }: { authors: AuthorConnection[] }) {
  const known = authors.filter((a) => a.papers.length > 0 || a.flagged);
  const others = authors.filter((a) => a.papers.length === 0 && !a.flagged);
  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-auto p-4 text-sm">
      <p className="text-xs text-muted">
        Authors of this paper, and other papers by them that you&apos;ve read, starred, added to To read, annotated, or taken
        notes on.
      </p>
      {known.length === 0 && (
        <p className="rounded-lg border border-dashed border-line p-4 text-center text-xs text-muted">
          None of these authors appear in papers you&apos;ve saved yet.
        </p>
      )}
      <ul className="space-y-3">
        {known.map((a) => (
          <li key={a.id} className="rounded-lg border border-line bg-panel p-3">
            <div className="flex items-baseline justify-between gap-2">
              <Link href={`/authors/${a.id}`} className={`font-medium hover:underline ${a.flagged ? "text-amber-700 dark:text-amber-400" : ""}`}>
                {a.flagged && "★ "}
                {a.name}
              </Link>
              <FlagButton author={a} />
            </div>
            {a.papers.length > 0 && (
              <ul className="mt-2 space-y-1.5">
                {a.papers.map((p) => (
                  <li key={p.id}>
                    <Link href={`/papers/${encodeURIComponent(p.id)}`} className="block break-words leading-snug hover:underline">
                      <MathText text={p.title} />
                    </Link>
                    <div className="mt-0.5 flex flex-wrap gap-1 text-[11px]">
                      {p.read && <Badge tone="read">Read</Badge>}
                      {p.queued && <Badge tone="queued">To read</Badge>}
                      {p.inProgress && <Badge tone="progress">In progress</Badge>}
                      {p.starred && <Badge>Starred</Badge>}
                      {p.annotations > 0 && <Badge>{p.annotations} annotation{p.annotations === 1 ? "" : "s"}</Badge>}
                      {p.hasNote && <Badge>Notes</Badge>}
                      <span className="text-faint">{new Date(p.publishedAt).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      {others.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-bold text-muted">Other authors</h3>
          <ul className="space-y-0.5">
            {others.map((a) => (
              <li key={a.id} className="flex items-baseline justify-between gap-2">
                <Link href={`/authors/${a.id}`} className="text-fg-2 hover:underline">
                  {a.name}
                </Link>
                <FlagButton author={a} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function FlagButton({ author }: { author: AuthorConnection }) {
  return (
    <ToggleButton
      on={author.flagged}
      action={toggleAuthorFlag.bind(null, author.id)}
      className="shrink-0 text-xs hover:text-amber-600"
      onClass="font-medium text-amber-600"
      offClass="text-muted"
      onTitle="Saved authors boost a paper's relevance and are listed under Authors"
      offTitle="Saved authors boost a paper's relevance and are listed under Authors"
      onContent="★ Saved"
      offContent="Save"
    />
  );
}

function Badge({ children, tone = "default" }: { children: React.ReactNode; tone?: BadgeTone }) {
  return <span className={`rounded-md px-2 py-0.5 font-medium ${BADGE_TONES[tone]}`}>{children}</span>;
}

function AnnotationItem({
  annotation: a,
  palette,
  active,
  autoFocus,
  onJump,
  onPatch,
  onDelete,
}: {
  annotation: Annotation;
  palette: Palette;
  active: boolean;
  autoFocus: boolean;
  onJump: () => void;
  onPatch: (c: AnnotationPatch) => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState(a.comment ?? "");
  const [editing, setEditing] = useState(autoFocus);
  const ref = useRef<HTMLLIElement>(null);
  const isSticky = a.kind === "sticky";
  const slots = PALETTE_DEFS[palette].slots;

  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active]);
  // Sticky notes are edited on the page too; keep the sidebar copy current (adjusting state during render).
  const [seenComment, setSeenComment] = useState(a.comment);
  if (seenComment !== a.comment && !editing) {
    setSeenComment(a.comment);
    setDraft(a.comment ?? "");
  }

  const commit = () => {
    setEditing(false);
    if ((a.comment ?? "") !== draft.trim()) onPatch({ comment: draft.trim() || null });
  };

  return (
    <li
      ref={ref}
      className={`group rounded-lg border-l-4 bg-panel p-3 text-sm ${active ? "ring-1 ring-faint" : ""}`}
      style={{ borderLeftColor: hl(a.color) }}
    >
      <button onClick={onJump} className="block w-full text-left">
        <span className="mb-1 flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-faint">
          {isSticky ? (
            <>
              <StickyIcon className="h-3.5 w-3.5" fill={hl(a.color)} /> Sticky note · page {a.page}
            </>
          ) : (
            <>
              {a.comment && <CommentIcon className="h-3.5 w-3.5" fill={hl(a.color)} />} Page {a.page}
            </>
          )}
        </span>
        {!isSticky && <span className="block break-words italic text-fg-2">“{a.quote}”</span>}
      </button>

      {editing ? (
        <textarea
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) commit();
            if (e.key === "Escape") {
              setDraft(a.comment ?? "");
              setEditing(false);
            }
          }}
          rows={3}
          placeholder={isSticky ? "Your note… (⌘↵ to save)" : "Your comment… (⌘↵ to save)"}
          className="mt-2 w-full rounded-2xl border border-line bg-surface p-3 text-sm"
        />
      ) : a.comment ? (
        <p onClick={() => setEditing(true)} className="mt-2 cursor-text whitespace-pre-wrap text-fg">
          {a.comment}
        </p>
      ) : isSticky ? (
        <p onClick={() => setEditing(true)} className="mt-1 cursor-text text-faint">
          Empty note
        </p>
      ) : null}

      <div className="mt-2 flex items-center gap-2 text-xs text-muted opacity-70 group-hover:opacity-100">
        {!editing && !a.comment && !isSticky && (
          <button onClick={() => setEditing(true)} className="flex items-center gap-1 hover:text-fg">
            <CommentIcon className="h-3.5 w-3.5" /> Comment
          </button>
        )}
        <span className="flex gap-1">
          {HIGHLIGHT_COLORS.map((c) => (
            <button
              key={c}
              onClick={() => onPatch({ color: c })}
              className={`h-3.5 w-3.5 rounded-full border border-black/10 ${c === a.color ? "ring-1 ring-muted ring-offset-1 ring-offset-panel" : ""}`}
              style={{ background: hl(c) }}
              title={slots[c].name}
              aria-label={`Change color to ${slots[c].name}`}
            />
          ))}
        </span>
        <button onClick={onDelete} className="ml-auto hover:text-red-600">
          Delete
        </button>
      </div>
    </li>
  );
}

function NotesBox({ paperId, initial }: { paperId: string; initial: string }) {
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(text);

  const save = useCallback(() => {
    clearTimeout(timer.current);
    setStatus("saving");
    startTransition(async () => {
      await savePaperNote(paperId, latest.current);
      setStatus("saved");
    });
  }, [paperId]);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="p-4">
      <div className="mb-1.5 flex items-baseline justify-between">
        <h2 className="font-mono text-xs font-bold">Notes</h2>
        <span className="text-xs text-faint">{status === "saving" ? <LoadingText>Saving</LoadingText> : status === "saved" ? "Saved" : ""}</span>
      </div>
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          latest.current = e.target.value;
          setStatus("idle");
          clearTimeout(timer.current);
          timer.current = setTimeout(save, 800);
        }}
        onBlur={() => status === "idle" && text !== initial && save()}
        rows={6}
        placeholder="Your thoughts on this paper: key results, questions, how it relates to your work…"
        className="w-full resize-y rounded-2xl border border-line bg-surface p-3 text-sm"
      />
    </div>
  );
}
