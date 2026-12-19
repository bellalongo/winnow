"use client";

import { useActionState, useState } from "react";
import { signIn, signUp } from "./actions";
import { LoadingText } from "../dots";

const input =
  "w-full rounded-md border border-line bg-surface px-4 py-2 text-sm";

/** `note`: who can create an account (e.g. ".edu emails only"), shown on the form. */
export function LoginForm({ note }: { note: string | null }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [showPassword, setShowPassword] = useState(false);
  const [signInState, signInAction, signingIn] = useActionState(signIn, undefined);
  const [signUpState, signUpAction, signingUp] = useActionState(signUp, undefined);
  const isSignUp = mode === "signup";
  const error = isSignUp ? signUpState?.error : signInState?.error;
  const pending = signingIn || signingUp;

  return (
    <div className="rounded-3xl border border-line bg-surface p-7 bubble">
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
        <div className="relative">
          <input
            name="password"
            type={showPassword ? "text" : "password"}
            required
            minLength={8}
            placeholder={isSignUp ? "Password (8+ characters)" : "Password"}
            autoComplete={isSignUp ? "new-password" : "current-password"}
            className={`${input} pr-11`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            title={showPassword ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-muted hover:text-accent-text"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-[18px] w-[18px]"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
              <circle cx="12" cy="12" r="3" />
              {showPassword && <path d="M4 4l16 16" />}
            </svg>
          </button>
        </div>
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <button
          disabled={pending}
          className="w-full rounded-md btn-primary py-2 text-sm font-medium disabled:opacity-50"
        >
          {pending ? <LoadingText>One moment</LoadingText> : isSignUp ? "Create account" : "Sign in"}
        </button>
      </form>
      {note && isSignUp && (
        <p className="mt-4 rounded-lg bg-accent-soft px-3 py-2 text-center text-xs font-medium text-accent">
          {note}
        </p>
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
