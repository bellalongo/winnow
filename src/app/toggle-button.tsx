"use client";

import { useOptimistic, useTransition } from "react";

/**
 * An on/off button (star, To read, Read, Save author…) that changes the moment you click it.
 * The server action runs in the background; if it fails, the page refresh puts the old state back.
 */
export function ToggleButton({
  on,
  action,
  className = "",
  onClass = "",
  offClass = "",
  onContent,
  offContent,
  onTitle,
  offTitle,
  onLabel,
  offLabel,
}: {
  on: boolean;
  action: () => Promise<unknown>;
  className?: string;
  onClass?: string;
  offClass?: string;
  onContent: React.ReactNode;
  offContent: React.ReactNode;
  onTitle?: string;
  offTitle?: string;
  onLabel?: string;
  offLabel?: string;
}) {
  const [shown, setShown] = useOptimistic(on);
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={shown}
      data-loading={pending || undefined}
      aria-label={shown ? onLabel : offLabel}
      title={shown ? onTitle : offTitle}
      className={`${className} ${shown ? onClass : offClass}`}
      onClick={() =>
        startTransition(async () => {
          setShown(!shown);
          await action();
        })
      }
    >
      {shown ? onContent : offContent}
    </button>
  );
}
