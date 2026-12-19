/** Three dots that hop one after another, for "Loading…"-style text. Works in server and client components. */
export function Dots() {
  return (
    <span className="loading-dots" aria-hidden>
      <span>.</span>
      <span>.</span>
      <span>.</span>
    </span>
  );
}

/**
 * "Loading papers" + hopping dots. Screen readers hear the words with a plain ellipsis.
 * data-loading: while it's on screen, the mouse cursor is the spinning planet (BusyCursor).
 */
export function LoadingText({ children }: { children: string }) {
  return (
    <span data-loading>
      {children}
      <span className="sr-only">…</span>
      <Dots />
    </span>
  );
}
