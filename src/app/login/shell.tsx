import { DefaultAppearance } from "../appearance";

/** The centered planet, title and tagline around each sign-in page's card. */
export function LoginShell({ tagline, children }: { tagline: string; children: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-16">
      <DefaultAppearance />
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- the site icon (ringed planet) */}
          <img
            src="/icon.svg"
            alt=""
            width={64}
            height={64}
            className="mx-auto mb-3 h-16 w-16 rounded-2xl shadow-[3px_3px_0_0_var(--ink)]"
          />
          <h1 className="text-5xl">Winnow</h1>
          <p className="mt-1 text-sm text-muted">{tagline}</p>
        </div>
        {children}
      </div>
    </main>
  );
}
