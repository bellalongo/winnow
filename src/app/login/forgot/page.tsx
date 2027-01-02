import type { Metadata } from "next";
import Link from "next/link";
import { emailEnabled } from "@/lib/email";
import { LoginShell } from "../shell";
import { card } from "../styles";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Forgot password · Winnow" };

export default function ForgotPage() {
  return (
    <LoginShell tagline="Reset your password.">
      {emailEnabled() ? (
        <ForgotForm />
      ) : (
        <div className={`${card} text-center text-sm`}>
          <p>Password reset isn&rsquo;t set up on this site yet.</p>
          <Link href="/login" className="mt-4 inline-block font-medium text-accent hover:underline">
            Back to sign in
          </Link>
        </div>
      )}
    </LoginShell>
  );
}
