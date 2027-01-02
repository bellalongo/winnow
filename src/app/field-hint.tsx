"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type Hint = { field: Field; text: string; top: number; left: number };

/** Friendlier wording than the browser's, for the checks our forms use. */
function message(field: Field): string {
  const v = field.validity;
  if (v.valueMissing) return field.type === "email" ? "Enter your email." : "Please fill this in.";
  if (v.typeMismatch && field.type === "email") return "That doesn't look like an email address.";
  if (v.tooShort && "minLength" in field) return `Use at least ${field.minLength} characters.`;
  return field.validationMessage;
}

/**
 * Replaces the browser's own "Please fill out this field" bubble, which sites can't style, with one in
 * Winnow's look. Works for every form: it catches each field's `invalid` event, hides the browser's
 * bubble, and shows ours under the first field that needs fixing until you type or click away.
 */
export function FieldHint() {
  const [hint, setHint] = useState<Hint | null>(null);

  useEffect(() => {
    let shown = false; // only the first invalid field of one submit
    const onInvalid = (e: Event) => {
      const field = e.target as Field;
      if (!(field instanceof HTMLElement)) return;
      e.preventDefault();
      if (shown) return;
      shown = true;
      // The browser fires `invalid` for each bad field in turn, with microtasks run in between: wait a task.
      setTimeout(() => (shown = false));
      field.focus({ preventScroll: true });
      field.scrollIntoView({ block: "nearest" });
      const r = field.getBoundingClientRect();
      setHint({ field, text: message(field), top: r.bottom + window.scrollY + 6, left: r.left + window.scrollX });
    };
    document.addEventListener("invalid", onInvalid, true);
    return () => document.removeEventListener("invalid", onInvalid, true);
  }, []);

  useEffect(() => {
    if (!hint) return;
    const clear = () => setHint(null);
    const { field } = hint;
    field.addEventListener("input", clear);
    field.addEventListener("blur", clear);
    window.addEventListener("resize", clear);
    const timer = setTimeout(clear, 6000);
    return () => {
      field.removeEventListener("input", clear);
      field.removeEventListener("blur", clear);
      window.removeEventListener("resize", clear);
      clearTimeout(timer);
    };
  }, [hint]);

  if (!hint) return null;
  return createPortal(
    <div
      role="alert"
      style={{ top: hint.top, left: hint.left }}
      className="field-hint absolute z-[100] max-w-xs rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-accent shadow-[2px_2px_0_0_var(--ink)]"
    >
      <span aria-hidden className="mr-1.5">
        ✦
      </span>
      {hint.text}
    </div>,
    document.body,
  );
}
