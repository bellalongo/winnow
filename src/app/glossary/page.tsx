import { BackLink } from "../back-link";
import { Suspense } from "react";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { cleanContext, SOURCE_LABEL } from "@/lib/define";
import { requireUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { termHref } from "@/lib/terms";
import { AppearanceSync } from "../appearance";
import { Highlight } from "../highlight";
import { MathText } from "../math-text";
import { LoadingText } from "@/app/dots";
import Form from "next/form";


export const metadata = { title: "Glossary · Winnow" };

export default function GlossaryPage(props: PageProps<"/glossary">) {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-10">
      <header>
        <BackLink className="text-sm text-muted hover:text-fg">← Feed</BackLink>
        <h1 className="mt-2 text-5xl">Glossary</h1>
      </header>
      <Suspense fallback={<p className="text-sm text-muted"><LoadingText>Loading</LoadingText></p>}>
        <Glossary {...props} />
      </Suspense>
    </main>
  );
}

async function Glossary({ searchParams }: PageProps<"/glossary">) {
  const q = String((await searchParams).q ?? "").trim().slice(0, 100);
  const user = await requireUser();
  const [settings, rows] = await Promise.all([
    getSettings(user.id),
    db
      .select({
        id: schema.savedTerms.id,
        term: schema.savedTerms.term,
        definition: schema.savedTerms.definition,
        expansion: schema.savedTerms.expansion,
        source: schema.savedTerms.source,
        context: schema.savedTerms.context,
        page: schema.savedTerms.page,
        createdAt: schema.savedTerms.createdAt,
        paperId: schema.papers.id,
        title: schema.papers.title,
      })
      .from(schema.savedTerms)
      .innerJoin(schema.papers, eq(schema.papers.id, schema.savedTerms.paperId))
      .where(eq(schema.savedTerms.userId, user.id))
      .orderBy(desc(schema.savedTerms.createdAt)),
  ]);

  const needle = q.toLowerCase();
  const matching = q
    ? rows.filter((r) => `${r.term}\n${r.expansion ?? ""}\n${r.definition ?? ""}`.toLowerCase().includes(needle))
    : rows;

  // One entry per term (case-insensitive); each paper's definition under it.
  const entries = new Map<string, { term: string; defs: typeof rows }>();
  for (const r of matching) {
    const key = r.term.toLowerCase();
    const e = entries.get(key) ?? { term: r.term, defs: [] };
    e.defs.push(r);
    entries.set(key, e);
  }
  const sorted = [...entries.values()].sort((a, b) => a.term.localeCompare(b.term, undefined, { sensitivity: "base" }));
  const letters = new Map<string, typeof sorted>();
  for (const e of sorted) {
    const l = /^[a-z]/i.test(e.term) ? e.term[0].toUpperCase() : "#";
    letters.set(l, [...(letters.get(l) ?? []), e]);
  }

  return (
    <div className="space-y-6">
      <AppearanceSync settings={settings} />
      <Form action="/glossary" className="flex gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search your terms and definitions…"
          className="flex-1 rounded-md border border-line bg-surface px-4 py-1.5"
        />
        <button className="btn-primary rounded-md px-4 py-1.5 font-bold">Search</button>
      </Form>

      {rows.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line p-8 text-center text-sm text-muted">
          No key terms yet. In the reader, select a word or phrase and click <b className="text-accent">✦ Key term</b> to save it
          with its definition from the paper.
        </p>
      ) : sorted.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-line p-8 text-center text-sm text-muted">No terms match “{q}”.</p>
      ) : (
        <>
          <p className="text-xs text-muted">
            {sorted.length} term{sorted.length === 1 ? "" : "s"}
            {q && (
              <>
                {" "}
                matching “{q}” ·{" "}
                <Link href="/glossary" className="hover:text-fg hover:underline">
                  show all
                </Link>
              </>
            )}
          </p>
          {[...letters].map(([letter, list]) => (
            <section key={letter} className="space-y-3">
              <h2 className="text-3xl text-accent">{letter}</h2>
              <ul className="space-y-3">
                {list.map((e) => (
                  <li key={e.term} className="bubble rounded-2xl border bg-surface p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-base font-bold text-accent">
                        <Highlight text={e.term} keywords={q ? [q] : []} />
                      </h3>
                      <Link href={termHref(e.term)} className="text-xs text-muted hover:text-fg hover:underline">
                        Papers about it →
                      </Link>
                    </div>
                    <ul className="mt-2 space-y-2.5">
                      {e.defs.map((d) => (
                        <li key={d.id} className="text-sm">
                          {d.expansion && (
                            <p className="text-xs text-fg-2">
                              stands for <b>{d.expansion}</b>
                            </p>
                          )}
                          {d.definition ? (
                            <p className="leading-relaxed text-fg">
                              <Highlight text={d.definition} keywords={q ? [q] : []} />
                              {d.source && d.source !== "you" && <span className="ml-1.5 text-[10px] text-muted">({SOURCE_LABEL[d.source]})</span>}
                            </p>
                          ) : (
                            !d.expansion && (
                              <p className="italic text-muted">No definition yet. Open the paper to write one.</p>
                            )
                          )}
                          {d.context && (
                            <details className="mt-1 text-xs text-muted">
                              <summary className="cursor-pointer hover:text-fg">How the paper uses it</summary>
                              <p className="mt-1 leading-relaxed">“{cleanContext(d.context)}”</p>
                            </details>
                          )}
                          <Link
                            href={`/papers/${encodeURIComponent(d.paperId)}`}
                            className="mt-0.5 block text-xs text-muted hover:text-fg hover:underline"
                          >
                            — <MathText text={d.title} />
                            {d.page ? `, p. ${d.page}` : ""}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
