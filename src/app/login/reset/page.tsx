import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoadingText } from "../../dots";
import { LoginShell } from "../shell";
import { card } from "../styles";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Choose a new password · Winnow" };

export default function ResetPage(props: PageProps<"/login/reset">) {
  return (
    <LoginShell tagline="Choose a new password.">
      <Suspense
        fallback={
          <p className={`${card} text-sm text-muted`}>
            <LoadingText>Loading</LoadingText>
          </p>
        }
      >
        <Reset {...props} />
      </Suspense>
    </LoginShell>
  );
}

async function Reset({ searchParams }: PageProps<"/login/reset">) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !token) {
    return (
      <div className={`${card} space-y-3 text-center text-sm`}>
        <p>This reset link is incomplete or has expired.</p>
        <Link href="/login/forgot" className="inline-block font-medium text-accent hover:underline">
          Send a new link
        </Link>
      </div>
    );
  }
  return <ResetForm token={token} />;
}
