import type { Metadata } from "next";
import { Suspense } from "react";
import { emailEnabled } from "@/lib/email";
import { signupNote } from "@/lib/signup-rules";
import { LoginForm } from "./login-form";
import { LoginShell } from "./shell";

export const metadata: Metadata = { title: "Sign in · Winnow" };

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <LoginShell tagline="Your daily astro-ph, notes, and annotations.">
      <Suspense fallback={<LoginForm note={signupNote()} canReset={emailEnabled()} />}>
        <WithNotice {...props} />
      </Suspense>
    </LoginShell>
  );
}

/** After a password reset, /login?reset=1 says so above the form. */
async function WithNotice({ searchParams }: PageProps<"/login">) {
  const { reset } = await searchParams;
  return (
    <LoginForm
      note={signupNote()}
      canReset={emailEnabled()}
      notice={reset ? "Password changed. Sign in with your new password." : undefined}
    />
  );
}
