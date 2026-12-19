import { BackLink } from "../back-link";
import { Suspense } from "react";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { AppearanceSync } from "../appearance";
import { signOut } from "../login/actions";
import { SettingsForm } from "./settings-form";
import { LoadingText } from "@/app/dots";

export const metadata = { title: "Settings · Winnow" };

export default function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 px-5 py-10">
      <header>
        <BackLink className="text-sm text-muted hover:text-fg">← Feed</BackLink>
        <h1 className="mt-2 text-5xl">Settings</h1>
      </header>
      <Suspense fallback={<p className="text-sm text-muted"><LoadingText>Loading</LoadingText></p>}>
        <Settings />
      </Suspense>
    </main>
  );
}

async function Settings() {
  const user = await requireUser();
  const settings = await getSettings(user.id);
  return (
    <>
      <AppearanceSync settings={settings} />
      <SettingsForm initial={settings} />
      <section className="space-y-2 rounded-xl border border-line bg-surface p-5">
        <h2 className="text-3xl">Account</h2>
        <p className="text-sm text-muted">
          Signed in as <span className="text-fg">{user.name || user.email}</span>
          {user.name && <> ({user.email})</>}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/?tour=1" className="rounded-md border border-line px-4 py-1.5 text-sm hover:bg-chip">
            ✦ Replay the welcome tour
          </Link>
          <form action={signOut}>
            <button className="rounded-md border border-line px-4 py-1.5 text-sm hover:bg-chip">Sign out</button>
          </form>
        </div>
      </section>
      <footer className="pt-2 text-center">
        <a
          href="https://github.com/bellalongo/winnow"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 text-sm text-muted hover:text-accent-text"
          title="Winnow's source code, open source under the MIT License"
        >
          <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor" aria-hidden>
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
          </svg>
          Winnow on GitHub ↗
        </a>
        <p className="mt-1 text-xs text-muted">Open source under the MIT License</p>
      </footer>
    </>
  );
}
