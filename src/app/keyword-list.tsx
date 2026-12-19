"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import { addKeyword, removeInterest } from "./actions";
import { Toast } from "./toast";
import { LoadingText } from "./dots";

/**
 * Your keywords, with × to remove one and a box to add more. Changing them re-ranks the whole feed,
 * which takes a moment, so a pop-up says what's happening and the chip fades while it's removed.
 */
export function KeywordList({ keywords }: { keywords: { id: number; value: string }[] }) {
  const [pending, startTransition] = useTransition();
  const [working, setWorking] = useState<{ text: string; removing?: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const dismiss = useCallback(() => setMessage(null), []);
  const input = useRef<HTMLInputElement>(null);

  const run = (text: string, done: string, removing: number | undefined, action: () => Promise<void>) => {
    setMessage(null);
    setWorking({ text, removing });
    startTransition(async () => {
      try {
        await action();
        setMessage(done);
      } catch {
        setMessage("Couldn't update your keywords. Try again.");
      }
    });
  };

  return (
    <div aria-busy={pending}>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {keywords.map((k) => {
          const going = pending && working?.removing === k.id;
          return (
            <li
              key={k.id}
              className={`flex items-center rounded-md border border-line bg-surface py-0.5 pl-3 pr-1 transition ${going ? "opacity-40" : ""}`}
            >
              {k.value}
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  run(`Removing “${k.value}” and re-ranking your feed…`, `Removed “${k.value}”.`, k.id, () =>
                    removeInterest(k.id),
                  )
                }
                className="ml-1 rounded-md px-1.5 text-faint hover:text-red-500"
                aria-label={`Remove ${k.value}`}
              >
                ×
              </button>
            </li>
          );
        })}
        {keywords.length === 0 && <li className="text-faint">None yet. Add a few below to get recommendations.</li>}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const value = String(form.get("value") ?? "").trim();
          if (!value) return;
          run(`Adding “${value}” and re-ranking your feed…`, `Added “${value}”.`, undefined, async () => {
            await addKeyword(form);
            if (input.current) input.current.value = "";
          });
        }}
        className="mt-2 flex gap-2"
      >
        <input
          ref={input}
          name="value"
          required
          placeholder="e.g. stellar flares, M dwarfs, JWST"
          className="flex-1 rounded-md border border-line bg-surface px-4 py-1.5"
        />
        <button disabled={pending} className="rounded-md btn-primary px-4 py-1.5 font-medium disabled:opacity-50">
          {pending && working?.removing === undefined ? <LoadingText>Adding</LoadingText> : "Add"}
        </button>
      </form>
      <Toast pending={pending} pendingText={working?.text ?? "Updating…"} message={message} onDismiss={dismiss} />
    </div>
  );
}
