"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestReset } from "../actions";
import { LoadingText } from "../../dots";
import { card, input } from "../styles";

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestReset, undefined);
  return (
    <div className={card}>
      {state?.sent ? (
        <div className="space-y-3 text-sm" role="status">
          <p className="font-medium">Check your email.</p>
          <p className="text-muted">
            If an account uses that address, a link to choose a new password is on its way. It works once, for 1 hour.
            Check your spam folder if it doesn&rsquo;t show up in a few minutes.
          </p>
        </div>
      ) : (
        <form action={action} className="space-y-3">
          <p className="text-sm text-muted">
            Enter the email you signed up with and we&rsquo;ll send you a reset link.
          </p>
          <input name="email" type="email" required placeholder="Email" autoComplete="email" className={input} />
          {state?.error && <p className="text-sm text-red-600 dark:text-red-400">{state.error}</p>}
          <button
            disabled={pending}
            className="w-full rounded-md btn-primary py-2 text-sm font-medium disabled:opacity-50"
          >
            {pending ? <LoadingText>Sending</LoadingText> : "Send reset link"}
          </button>
        </form>
      )}
      <p className="mt-4 text-center text-sm">
        <Link href="/login" className="font-medium text-accent hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
