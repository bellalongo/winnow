# Winnow

A local app that pulls each day's astro-ph papers from arXiv, ranks them by relevance to you, lets you write notes on them, and remembers which authors you've read so it can point out the ones you should recognize.

## Stack

- **Next.js 16** (App Router, TypeScript, Tailwind)
- **Better Auth** for email/password accounts
- **SQLite** via **Drizzle ORM** + `@libsql/client`. All data lives in `data/papers.db` (git-ignored). Back up that one file to keep your notes.
- **arXiv API** (Atom feed, parsed with `fast-xml-parser`)

## Setup

```bash
npm install
cp .env.example .env.local   # then fill in BETTER_AUTH_SECRET: openssl rand -base64 32
                             # (an empty secret makes logins use a public default)
npm run dev                  # http://localhost:3000
```

### Paper digests: free by default, Claude optional

Every card shows **key terms**, **methods / ML / data**, the paper's **first, most-referenced, and last figures**, and **key points**. All of it works out of the box with no AI and no cost:

- Key terms: phrases common in this paper but rare across all stored astro-ph papers (TF-IDF)
- Methods / ML / data / software: basic method categories (photometry, emission line analysis, light curve modeling, drizzling, experiment/lab, …), ML methods, surveys/telescopes, and software packages (MOSFiT, Bagpipes, Prospector, scarlet, …), all from curated lists in `src/lib/local-digest.ts` you can extend
- Key points: the abstract's most informative sentences
- Figures: from arXiv's HTML version of the paper

**Optional upgrade (off by default; the app makes no AI calls unless you turn it on):** with Claude API credentials, each paper instead gets a 5-sentence summary of the *full text* plus Claude's keywords and methods (`claude-opus-5-5`). Put both of these in `.env.local`:

```bash
WINNOW_AI=on
ANTHROPIC_API_KEY=...          # or sign in with `ant auth login` instead
```

Then restart `npm run dev`. Each paper is summarized once (about $0.06 to $0.12 with the full text) and cached for every account.

The database (`data/papers.db`) is created and migrated automatically on start. Create an account on the login page; every account has its own reading status, stars, saved authors, keywords, and notes, while papers themselves are shared.

Pick a range (Today, Last 3 days, Last week) and click **Fetch papers**. By default it pulls all of astro-ph; under **Your interests** you can narrow to specific subfields (SR, EP, GA, CO, HE, IM) and add keywords to rank by. arXiv announces new papers at 20:00 US Eastern, Sunday to Thursday, so "Today" is empty until then.

### Using it

- **Inbox**: everything you haven't read or skipped from the day range you last fetched (Today = the latest listing; picking a range does nothing until you click **Fetch papers**), with your **Top 5** first. Keywords are highlighted in your theme color; hover a figure for a large preview with its caption. Each paper has a **relevance score** (0–100; hover it for the breakdown: keyword in title +3, in abstract +1, saved author +5, author you've read +2).
- **To read**: your reading list. Click **+ To read** on any paper; marking it read takes it off the list.
- **Reader**: click a title. Select text to highlight or comment (comment markers sit in the margin), use **Sticky note** to pin a note anywhere on a page (drag to move, drag its corner to resize), and open the **Authors** tab to see other papers by these authors that you've read, starred, queued, or annotated.
- **Author pages**: click any author name. Shows their institution and research areas (from [OpenAlex](https://openalex.org), matched by name; only the name is sent), themes in their papers, your private note on them, your annotations on their papers, their first-author vs co-authored papers, and their latest arXiv papers.
- **Key terms**: click a key term, method, or software name on any paper (or use **Search terms** in the top bar) to see every paper in your library about it from the last day, last 3 days, or last week (the default), ranked by how central the term is, with the term highlighted in your theme color and the terms that often come with it. Papers you've saved (read, starred, queued, or annotated) that are older than the range are listed below under **From your papers**. One click adds it to your keywords.
- **Glossary**: in the reader, select a word or phrase and click **✦ Key term**, then type your definition. It's saved with what an acronym stands for (spelled out from the paper, e.g. CSM → circumstellar material) and the sentence where the paper uses it, all found in the PDF on your computer. Edit or delete terms in the reader's **Key terms** tab; see all of them, searchable, under **Glossary** in the top bar.
- **How key terms are picked**: astronomy concepts from the [Unified Astronomy Thesaurus](https://astrothesaurus.org) and named objects (NGC 628, SN 1987A, GJ 3470 b…) that are central to the paper but not common across your library; vague words are filtered out. When a paper's full text has been downloaded from arXiv (it is when its figures load), key terms and methods come from the whole paper, not just the abstract.
- **Saved authors**: press **☆ Save author** on an author page (or **Save** in the reader's Authors tab). **★ Saved** in the top bar lists them all with their institution, papers in your library, latest paper, and your note.
- **My papers**: every paper you've annotated, noted, starred, queued, or read, with your highlights, comments, and notes. Filter (Annotated / To read / Read / Starred), sort, and search across titles, abstracts, highlights, comments, and notes. **Your keywords** shows how many of your papers mention each of your keywords, plus key terms that keep coming up; each paper lists its relevant keywords. Click any of them to filter.
- **Settings**: light/dark/system mode, a color theme built from the [Paranal colormaps](https://github.com/granttremblay/Paranal_Colormaps) (Twilight, Dawn, Morning, Daylight, Noon, Dusk, Sunset, Midnight), and highlight palette (including a colorblind-safe one).
- Titles and abstracts render their LaTeX ($z\sim7$, H$\alpha$) with KaTeX. Reading status is color-coded: green = read, orange = to read.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run db:generate` | Generate a migration after editing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:studio` | Browse the database in Drizzle Studio |

Sync without the UI (e.g. from a daily cron):

```bash
curl -X POST "http://localhost:3000/api/sync?range=today"   # or 3d, week
```

## Layout

```
src/
  db/schema.ts        shared: papers, authors · per account: user_papers, user_authors, notes, interests
  db/auth-schema.ts   Better Auth tables (generated)
  lib/auth.ts         auth config · lib/session.ts requireUser()
  proxy.ts            redirects signed-out visitors to /login
  db/index.ts         database client
  lib/arxiv.ts        arXiv API client
  lib/astro.ts        the astro-ph subfields
  lib/sync.ts         fetch → upsert papers + authors
  lib/relevance.ts    scoring rules (weights live here)
  lib/feed.ts         loads papers + authors, ranks them
  app/page.tsx        home: interests, tabs, ranked feed
  app/paper-card.tsx  one paper: highlights, authors, actions
  app/papers/[id]/    PDF reader (react-pdf), highlights + comments + notes
  app/papers/page.tsx My papers: your papers, annotations, keyword search
  lib/arxiv-html.ts   figures + text from arXiv's HTML version
  lib/insights.ts     Claude digest (summary, keywords, methods), cached per paper
  app/api/papers/[id]/pdf  serves PDFs, cached in data/pdfs/
  app/actions.ts      server actions
  app/api/sync/       POST endpoint to trigger a sync
drizzle/              generated SQL migrations
```

## Roadmap

- [x] Curated feed: ranked by keywords, saved authors, authors you've read
- [x] Mark read / skip / star; save authors from their author page, listed under **Saved**
- [x] PDF reader: highlight, comment, and take notes, saved to your account
- [x] My papers page (annotations, keyword search)
- [x] Figures (first / most cited / last), key terms, methods; free digest or Claude summary
- [x] Inbox + To read list, Top 5, relevance score
- [x] Sticky notes, comment markers in the margin, highlight palettes
- [x] Authors tab in the reader; settings with light/dark mode and themes
- [x] Author pages: institution, research areas, papers, your notes
- [x] Clickable key terms / methods → papers about them; LaTeX titles; Paranal themes
- [ ] Render LaTeX in titles

## Hosting it (Vercel + Turso, free)

Locally the app keeps everything in `data/papers.db`. To put it online for other people:

1. **Database:** create a free [Turso](https://turso.tech) database (region: AWS US East) and an access token for it.
2. **App:** import this repo on [Vercel](https://vercel.com) and add these environment variables:
   - `DATABASE_URL`: the Turso URL (`libsql://….turso.io`)
   - `DATABASE_AUTH_TOKEN`: the Turso token
   - `BETTER_AUTH_SECRET`: a new random value (`openssl rand -base64 32`)
   - `BETTER_AUTH_URL`: the site's address, e.g. `https://winnow.vercel.app`
   - `CRON_SECRET`: another random value; it protects `/api/sync`
   - `ALLOWED_SIGNUPS` (optional): who may create an account: `.edu` (any university email), `@uni.edu` (one university), or single addresses, comma-separated. Leave it out to let anyone sign up.
   - Leave out `WINNOW_AI` and `ANTHROPIC_API_KEY`: everyone gets the free summaries and no AI is used. (Setting both turns on AI summaries for every user, billed to that key.)
3. Deploy. The build applies database migrations (`vercel-build`), `vercel.json` runs the app in US East next to the database, and a daily job fetches new papers at 03:00 UTC. Every `git push` redeploys.

## Credits

Key terms use the [Unified Astronomy Thesaurus](https://github.com/astrothesaurus/UAT) (concept names and alternate labels, in `src/lib/data/uat-terms.json`), licensed [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Color themes are built from Grant Tremblay's [Paranal colormaps](https://github.com/granttremblay/Paranal_Colormaps).

## License

Winnow is released under the [MIT License](LICENSE). The Unified Astronomy Thesaurus data keeps its own CC BY-SA 3.0 license, and the fonts in `assets/fonts` keep the SIL Open Font License.
