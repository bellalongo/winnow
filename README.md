<p align="center">
  <a href="https://astrowinnow.com"><img src="docs/images/banner.png" alt="Winnow: your daily astro-ph, notes, and annotations" width="820"></a>
</p>

<p align="center">
  <code>~/astro-ph — winnow</code><br>
  <em>today's astro-ph, ranked by what you care about</em>
</p>

<p align="center">
  <a href="https://astrowinnow.com"><img alt="Open Winnow" src="https://img.shields.io/badge/✦_open-astrowinnow.com-a45d8f?style=for-the-badge&labelColor=3a2b64"></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-6e4084?style=for-the-badge&labelColor=3a2b64"></a>
  <img alt="Next.js 16" src="https://img.shields.io/badge/next.js-16-cb798c?style=for-the-badge&labelColor=3a2b64">
  <img alt="No AI by default" src="https://img.shields.io/badge/AI-off_by_default-f2a49b?style=for-the-badge&labelColor=3a2b64">
</p>

---

## ✦ What it is

Winnow pulls each day's **astro-ph** papers from arXiv, ranks them by your keywords and the authors you follow, and gives you one place to **read, highlight, take notes, and build a glossary**. It remembers which authors you've read, so it can point out the names you should recognize.

<p align="center">
  <img src="docs/images/feed.png" alt="The Winnow feed: Top 5 for you, with key terms, methods, and figures on each paper" width="820">
</p>

<table>
<tr>
<td width="50%" valign="top">

### ☆ The feed
- **Top 5 for you**, then more matches and everything else, 5 at a time with **Show more**
- A **relevance score** for every paper (hover for the breakdown)
- **Key terms**, methods, data and software pulled from each paper
- The **first, most-cited and last figures**, with captions on hover
- **To read**, **In progress**, **Read** and **Starred** lists
- Add or remove keywords and the feed re-ranks, with a pop-up while it works

</td>
<td width="50%" valign="top">

### ✎ The reader
- **Highlight** in four colours and **comment**; sticky notes anywhere
- A **page counter** with jump-to-page, and it **saves your spot** in every paper
- Select a word to make it a **key term** with your own definition (rename or edit it later)
- An **Authors** tab: their other papers you've read or saved
- LaTeX in titles and abstracts, rendered with KaTeX

</td>
</tr>
<tr>
<td valign="top">

### ★ Authors
- Author pages with institution and research areas (via OpenAlex)
- **☆ Save author** on any author page; they're starred across the app and listed under **Authors** in the top bar
- A private note on each author, plus your notes on their papers

</td>
<td valign="top">

### ◐ Your library
- **My papers**: notes, collapsible highlights, authors and figures for every paper, all searchable
- **Glossary** of your key terms, and **Search terms** across papers
- Eight colour themes from the Paranal colormaps, light or dark; the planet icon (and the loading cursor, with its spinning ring) match

</td>
</tr>
</table>

<p align="center">
  <img src="docs/images/reader.png" alt="The reader: a PDF with a highlight, and the Annotations panel beside it" width="820">
</p>

### ◇ Accounts and privacy
- Sign up with a university (.edu) email on [astrowinnow.com](https://astrowinnow.com); a show-password button on the login page
- Forgot your password? Get a reset link by email; the link works once, for an hour
- Every account's notes, highlights, lists and authors are private to it
- Login attempts are limited, and pages send standard security headers
- **No AI by default**: digests come from the papers themselves, and definitions are written by you

---

## ✦ Run it yourself

```bash
npm install
cp .env.example .env.local   # then fill in BETTER_AUTH_SECRET: openssl rand -base64 32
npm run dev                  # http://localhost:3000
```

The database (`data/papers.db`) is created and migrated on start. Create an account on the login page, pick a range (Today, Last 3 days, Last week) and click **Fetch papers**. arXiv announces new papers at 20:00 US Eastern, Sunday to Thursday, so "Today" is empty until then.

> [!NOTE]
> **No AI, no cost by default.** Key terms, methods, key points and figures all come from the papers themselves (TF-IDF, curated lists, and arXiv's HTML). Key-term definitions are written by you.
> An optional Claude summary can be switched on with `WINNOW_AI=on` and your own `ANTHROPIC_API_KEY` in `.env.local`; it stays off unless you do.

<details>
<summary><b>How the ranking and digests work</b></summary>

- **Relevance score** (0–100): keyword in title +3, in abstract +1, author you follow +5, author you've read +2. Weights live in `src/lib/relevance.ts`.
- **Key terms**: astronomy concepts from the [Unified Astronomy Thesaurus](https://astrothesaurus.org) and named objects (NGC 628, SN 1987A, GJ 3470 b…) that are central to the paper but not common across your library; vague words are filtered out. When a paper's full text is downloaded, terms come from the whole paper.
- **Methods / ML / data / software**: curated lists in `src/lib/local-digest.ts` (photometry, light curve modeling, MOSFiT, Bagpipes, Prospector, …) that you can extend.
- **Key points**: the abstract's most informative sentences.
- **Figures**: from arXiv's HTML version of the paper.
- **Author pages**: matched by name on [OpenAlex](https://openalex.org); only the name is sent.

</details>

<details>
<summary><b>Hosting it (Vercel + Turso, free)</b></summary>

1. **Database:** create a free [Turso](https://turso.tech) database (region: AWS US East) and an access token for it.
2. **App:** import this repo on [Vercel](https://vercel.com) and add these environment variables:
   - `DATABASE_URL`: the Turso URL (`libsql://….turso.io`)
   - `DATABASE_AUTH_TOKEN`: the Turso token
   - `BETTER_AUTH_SECRET`: a new random value (`openssl rand -base64 32`)
   - `BETTER_AUTH_URL`: the site's address, e.g. `https://winnow.vercel.app`
   - `CRON_SECRET`: another random value; it protects `/api/sync`
   - `ALLOWED_SIGNUPS` (optional): who may sign up: `.edu` (any university), `@uni.edu` (one university), or single addresses, comma-separated. Leave it out to let anyone sign up.
   - `RESEND_API_KEY` and `EMAIL_FROM` (optional): turn on "Forgot password?" emails through [Resend](https://resend.com). `EMAIL_FROM` is an address on a domain you've verified there, like `Winnow <noreply@yourdomain.com>`.
   - Leave out `WINNOW_AI` and `ANTHROPIC_API_KEY` so no AI is used.
3. Deploy. The build applies database migrations (`vercel-build`), `vercel.json` runs the app in US East next to the database, and a daily job fetches new papers at 03:00 UTC. Every `git push` redeploys.

</details>

<details>
<summary><b>Scripts</b></summary>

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

</details>

<details>
<summary><b>Stack and layout</b></summary>

**Next.js 16** (App Router, TypeScript, Tailwind) · **Better Auth** · **SQLite / Turso** via **Drizzle ORM** · **react-pdf** · **KaTeX** · the **arXiv API**

```
src/
  db/schema.ts        shared: papers, authors · per account: user_papers, notes, interests, …
  lib/auth.ts         auth config · lib/session.ts requireUser()
  proxy.ts            redirects signed-out visitors to /login
  lib/arxiv.ts        arXiv API client · lib/sync.ts fetch → upsert papers + authors
  lib/relevance.ts    scoring rules · lib/feed.ts loads and ranks the feed
  lib/arxiv-html.ts   figures + text from arXiv's HTML version
  app/page.tsx        home: interests, tabs, ranked feed
  app/paper-card.tsx  one paper: highlights, authors, actions
  app/papers/[id]/    PDF reader: highlights, comments, notes, key terms
  app/papers/page.tsx My papers
  app/actions.ts      server actions · app/api/sync/ daily fetch
drizzle/              generated SQL migrations
```

</details>

---

## ✦ Credits

Key terms use the [Unified Astronomy Thesaurus](https://github.com/astrothesaurus/UAT) (in `src/lib/data/uat-terms.json`), licensed [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Colour themes are built from Grant Tremblay's [Paranal colormaps](https://github.com/granttremblay/Paranal_Colormaps). The fonts are [VT323](https://fonts.google.com/specimen/VT323) and [Space Mono](https://fonts.google.com/specimen/Space+Mono) (SIL Open Font License).

## ✦ License

Winnow is released under the [MIT License](LICENSE). The Unified Astronomy Thesaurus data keeps its own CC BY-SA 3.0 license, and the fonts in `assets/fonts` keep the SIL Open Font License.

<p align="center"><sub>✦ · made for reading the sky one abstract at a time · ✦</sub></p>
