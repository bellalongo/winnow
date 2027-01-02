"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPassword } from "../actions";
import { LoadingText } from "../../dots";
import { PasswordInput } from "../password-input";
import { card, input } from "../styles";

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPassword, undefined);
  return (
    <div className={card}>
      <form action={action} className="space-y-3">
        <input type="hidden" name="token" value={token} />
        <PasswordInput
          minLength={8}
          placeholder="New password (8+ characters)"
          autoComplete="new-password"
          className={input}
        />
        {state?.error && <p className="text-sm text-red-600 dark:text-red-400">{state.error}</p>}
        <button
          disabled={pending}
          className="w-full rounded-md btn-primary py-2 text-sm font-medium disabled:opacity-50"
        >
          {pending ? <LoadingText>Saving</LoadingText> : "Save new password"}
        </button>
      </form>
      <p className="mt-3 text-center text-xs text-muted">This signs you out on every device.</p>
      <p className="mt-4 text-center text-sm">
        <Link href={state?.error ? "/login/forgot" : "/login"} className="font-medium text-accent hover:underline">
          {state?.error ? "Send a new link" : "Back to sign in"}
        </Link>
      </p>
    </div>
  );
}
