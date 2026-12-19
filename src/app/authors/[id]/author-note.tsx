"use client";

import { useRef, useState, useTransition } from "react";
import { saveAuthorNote } from "../../actions";
import { LoadingText } from "@/app/dots";

/** Your private note about this author; saves as you type. */
export function AuthorNote({ authorId, initial }: { authorId: number; initial: string }) {
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState<"" | "saving" | "saved">("");
  const [, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const save = (value: string) => {
    setStatus("saving");
    startTransition(async () => {
      await saveAuthorNote(authorId, value);
      setStatus("saved");
    });
  };

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between">
        <h2 className="font-mono text-xs font-bold">Your note on this author</h2>
        <span className="text-xs text-faint">{status === "saving" ? <LoadingText>Saving</LoadingText> : status === "saved" ? "Saved" : ""}</span>
      </div>
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          clearTimeout(timer.current);
          const v = e.target.value;
          timer.current = setTimeout(() => save(v), 800);
        }}
        rows={3}
        placeholder="Who they are to you: met at a conference, my advisor's collaborator, does the TESS flare catalogs…"
        className="w-full resize-y rounded-2xl border border-line bg-surface p-3 text-sm"
      />
    </div>
  );
}
