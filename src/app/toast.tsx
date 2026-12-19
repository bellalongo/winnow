"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { LoadingText } from "./dots";

/**
 * The small pop-up in the bottom-right corner. While `pending`, it shows `pendingText` with "⋯";
 * afterwards `message` with "✦", which fades after a few seconds (onDismiss clears it).
 */
export function Toast({
  pending,
  pendingText,
  message,
  onDismiss,
}: {
  pending: boolean;
  pendingText: string;
  message: string | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (pending || !message) return;
    const t = setTimeout(onDismiss, 7000);
    return () => clearTimeout(t);
  }, [pending, message, onDismiss]);

  if (!pending && !message) return null;
  return createPortal(
    <div
      role="status"
      className="toast-in bubble fixed bottom-5 right-5 z-50 flex max-w-sm items-start gap-3 rounded-xl border bg-surface px-4 py-3 font-mono text-xs text-fg-2"
    >
      <span className="text-accent" aria-hidden>
        {pending ? "⋯" : "✦"}
      </span>
      <span className="flex-1">
        {pending ? (
          pendingText.endsWith("…") ? (
            <LoadingText>{pendingText.slice(0, -1)}</LoadingText>
          ) : (
            pendingText
          )
        ) : (
          message
        )}
      </span>
      {!pending && (
        <button onClick={onDismiss} className="text-faint hover:text-fg" aria-label="Dismiss">
          ×
        </button>
      )}
    </div>,
    document.body,
  );
}
