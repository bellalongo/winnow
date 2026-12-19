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

/** "Loading papers" + hopping dots. Screen readers hear the words with a plain ellipsis. */
export function LoadingText({ children }: { children: string }) {
  return (
    <>
      {children}
      <span className="sr-only">…</span>
      <Dots />
    </>
  );
}
