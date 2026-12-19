"use client";

import { useActionState, useEffect, useRef } from "react";
import { addPapers, type AddPaperState } from "./actions";
import { LoadingText } from "../dots";

/** Paste arXiv links or IDs and add them to My papers or To read. */
export function AddPaper() {
  const [state, action, pending] = useActionState<AddPaperState, FormData>(addPapers, undefined);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} id="add" className="space-y-2 rounded-2xl border border-line bg-surface p-4">
      <label htmlFor="add-ids" className="block text-[13px] font-bold text-accent">
        + Add a paper
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="add-ids"
          name="ids"
          required
          placeholder="arXiv link or ID, e.g. 2412.01234 (several are fine)"
          className="min-w-0 flex-1 rounded-md border border-line bg-bg px-3 py-1.5 text-sm"
        />
        <button name="to" value="mine" disabled={pending} className="btn-primary rounded-md px-3 py-1.5 text-sm font-bold disabled:opacity-50">
          Add to My papers
        </button>
        <button
          name="to"
          value="queue"
          disabled={pending}
          className="rounded-md border border-orange-500 px-3 py-1.5 text-sm font-bold text-orange-700 hover:bg-orange-500/10 disabled:opacity-50 dark:text-orange-300"
        >
          Add to To read
        </button>
      </div>
      {pending && <p className="text-xs text-muted"><LoadingText>Looking it up on arXiv</LoadingText></p>}
      {!pending && state?.ok && <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">{state.ok}</p>}
      {!pending && state?.error && <p className="text-xs text-red-600 dark:text-red-400">{state.error}</p>}
    </form>
  );
}
