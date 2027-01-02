"use client";

import { useCallback, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RANGES, isRange, type Range } from "@/lib/ranges";
import { fetchPapers } from "./actions";
import { Dropdown } from "./dropdown";
import { Toast } from "./toast";
import { LoadingText } from "./dots";

const OPTIONS = (Object.keys(RANGES) as Range[]).map((value) => ({ value, label: RANGES[value].label }));

/**
 * Picking a day range switches the Inbox to it right away (?range= in the URL), showing papers already saved;
 * "Fetch papers" pulls that range from arXiv.
 */
export function FetchButton() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const urlRange = params.get("range");
  const applied: Range = isRange(urlRange) ? urlRange : "today";
  const [range, setRange] = useState<Range>(applied);
  // Follow the URL when it changes some other way (back button, a link).
  const [seen, setSeen] = useState<Range>(applied);
  if (seen !== applied) {
    setSeen(applied);
    setRange(applied);
  }
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  // The result shows as a small pop-up in the corner and fades after a few seconds.
  const dismiss = useCallback(() => setMessage(null), []);

  const showInInbox = (r: Range) => {
    const next = new URLSearchParams(params);
    if (r === "today") next.delete("range");
    else next.set("range", r);
    next.delete("show");
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };

  return (
    <div className="text-sm" aria-busy={pending}>
      <div className="flex items-center gap-2">
        <Dropdown
          label="Time range"
          value={range}
          options={OPTIONS}
          onChange={(r) => {
            setRange(r);
            setMessage(null);
            if (r !== applied) startTransition(() => showInInbox(r));
          }}
          disabled={pending}
          className="w-36"
        />
        <button
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setMessage(null);
              try {
                const r = await fetchPapers(range);
                setMessage(
                  r.note ??
                    (r.cached
                      ? "Already up to date (fetched in the last few minutes)."
                      : `Fetched ${r.fetched} papers, ${r.added} new.`),
                );
                if (range !== applied) showInInbox(range);
                else router.refresh();
              } catch (e) {
                setMessage(e instanceof Error ? e.message : "Fetch failed");
              }
            })
          }
          className="btn-primary rounded-md px-4 py-1.5 font-bold disabled:opacity-50"
        >
          {pending ? <LoadingText>Fetching</LoadingText> : "Fetch papers"}
        </button>
      </div>
      <Toast pending={pending} pendingText="Asking arXiv…" message={message} onDismiss={dismiss} />
    </div>
  );
}
