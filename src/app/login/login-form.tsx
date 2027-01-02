"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signIn, signUp } from "./actions";
import { LoadingText } from "../dots";
import { PasswordInput } from "./password-input";
import { card, input } from "./styles";

/**
 * `note`: who can create an account (e.g. ".edu emails only"), shown on the form.
 * `canReset`: email is set up, so offer "Forgot password?". `notice`: a message to show, e.g. after a reset.
 */
export function LoginForm({ note, canReset, notice }: { note: string | null; canReset: boolean; notice?: string }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [signInState, signInAction, signingIn] = useActionState(signIn, undefined);
  const [signUpState, signUpAction, signingUp] = useActionState(signUp, undefined);
  const isSignUp = mode === "signup";
  const error = isSignUp ? signUpState?.error : signInState?.error;
  const pending = signingIn || signingUp;

  return (
    <div className={card}>
      <form action={isSignUp ? signUpAction : signInAction} className="space-y-3" key={mode}>
        {isSignUp && <input name="name" placeholder="Name" autoComplete="name" className={input} />}
        <input
          name="email"
          type="email"
          required
          placeholder={isSignUp && note?.includes(".edu") ? "University email (.edu)" : "Email"}
          autoComplete="email"
          className={input}
        />
        <PasswordInput
          minLength={8}
          placeholder={isSignUp ? "Password (8+ characters)" : "Password"}
          autoComplete={isSignUp ? "new-password" : "current-password"}
          className={input}
        />
        {!isSignUp && canReset && (
          <p className="-mt-1 text-right text-xs">
            <Link href="/login/forgot" className="text-muted hover:text-accent-text hover:underline">
              Forgot password?
            </Link>
          </p>
        )}
        {notice && !error && !isSignUp && <p className="text-sm text-accent">{notice}</p>}
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <button
          disabled={pending}
          className="w-full rounded-md btn-primary py-2 text-sm font-medium disabled:opacity-50"
        >
          {pending ? <LoadingText>One moment</LoadingText> : isSignUp ? "Create account" : "Sign in"}
        </button>
      </form>
      {note && isSignUp && (
        <p className="mt-4 rounded-lg bg-accent-soft px-3 py-2 text-center text-xs font-medium text-accent">{note}</p>
      )}
      <p className="mt-4 text-center text-sm text-muted">
        {isSignUp ? "Already have an account?" : "New here?"}{" "}
        <button
          type="button"
          onClick={() => setMode(isSignUp ? "signin" : "signup")}
          className="font-medium text-accent hover:underline"
        >
          {isSignUp ? "Sign in" : "Create an account"}
        </button>
      </p>
    </div>
  );
}
