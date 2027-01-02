import "server-only";
import { XMLParser } from "fast-xml-parser";
import { detexName } from "./tex-names";

const ARXIV_API = "https://export.arxiv.org/api/query";

export type ArxivPaper = {
  id: string; // without version, e.g. "2412.01234"
  version: string | null; // e.g. "v1"
  title: string;
  abstract: string;
  authors: string[];
  primaryCategory: string | null;
  categories: string[];
  absUrl: string;
  pdfUrl: string | null;
  publishedAt: Date;
  updatedAt: Date | null;
};

type FetchOptions = {
  categories: string[];
  /** Only papers submitted in the last N days. Omit to just take the newest. */
  days?: number;
  maxResults?: number;
};

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  isArray: (name) => ["entry", "author", "link", "category"].includes(name),
});

type Attr = Record<string, string>;
type AtomEntry = {
  id: string;
  title: string;
  summary: string;
  published: string;
  updated?: string;
  author?: { name: string }[];
  link?: Attr[];
  category?: Attr[];
  "arxiv:primary_category"?: Attr;
};

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** YYYYMMDDHHMM in UTC, the format arXiv's submittedDate filter expects. */
function arxivDate(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
}

export async function fetchArxivPapers({ categories, days, maxResults = 2000 }: FetchOptions): Promise<ArxivPaper[]> {
  if (categories.length === 0) return [];

  let query = categories.map((c) => `cat:${c}`).join(" OR ");
  if (days) {
    const now = new Date();
    const from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    query = `(${query}) AND submittedDate:[${arxivDate(from)} TO ${arxivDate(now)}]`;
  }

  return queryApi({
    search_query: query,
    sortBy: "submittedDate",
    sortOrder: "descending",
    start: "0",
    max_results: String(maxResults),
  });
}

/** Specific papers by arXiv id (used to repair stored metadata). */
export async function fetchArxivByIds(ids: string[]): Promise<ArxivPaper[]> {
  if (ids.length === 0) return [];
  return queryApi({ id_list: ids.join(","), start: "0", max_results: String(ids.length) });
}

/**
 * Today's listing, exactly as arXiv announced it (new submissions + cross-lists, no replacements).
 * Read straight from the RSS feed, which carries everything we need, so it's one fast request and
 * never touches the rate-limited search API. Empty between midnight ET and the next announcement.
 */
export async function fetchTodaysListing(categories: string[]): Promise<ArxivPaper[]> {
  // RSS accepts "astro-ph" for the whole archive, or "astro-ph.SR+astro-ph.EP" for subfields.
  const feedName = categories.map((c) => c.replace(/\.\*$/, "")).join("+");
  const res = await politeFetch(`https://rss.arxiv.org/rss/${feedName}`);
  const items: RssItem[] = rssParser.parse(await res.text())?.rss?.channel?.item ?? [];

  return items
    .filter((i) => ["new", "cross"].includes(String(i["arxiv:announce_type"] ?? "").trim()))
    .map((i) => {
      // guid: "oai:arXiv.org:2612.23084v1"
      const guid = typeof i.guid === "object" ? i.guid["#text"] : i.guid;
      const full = String(guid ?? "").replace(/^oai:arXiv\.org:/, "") || String(i.link).split("/abs/")[1];
      const m = full.match(/^(.*?)(v\d+)?$/);
      const id = m?.[1] ?? full;
      const categoriesList = (Array.isArray(i.category) ? i.category : [i.category]).filter(Boolean).map(String);
      const published = i.pubDate ? new Date(i.pubDate) : new Date();
      return {
        id,
        version: m?.[2] ?? null,
        title: clean(String(i.title ?? "")),
        // "arXiv:2612.23084v1 Announce Type: new \nAbstract: ..."
        abstract: clean(String(i.description ?? "").replace(/^[\s\S]*?Abstract:\s*/, "")),
        authors: splitAuthors(String(i["dc:creator"] ?? "")),
        primaryCategory: categoriesList[0] ?? null, // arXiv lists the primary category first
        categories: categoriesList,
        absUrl: `https://arxiv.org/abs/${id}`,
        pdfUrl: `https://arxiv.org/pdf/${full}`,
        publishedAt: published,
        updatedAt: null,
      };
    })
    .filter((p) => p.id && p.title);
}

type RssItem = {
  title?: string;
  link?: string;
  description?: string;
  guid?: string | { "#text": string };
  category?: string | string[];
  pubDate?: string;
  "dc:creator"?: string;
  "arxiv:announce_type"?: string;
};

/** "A. Smith, B. Jones and C. Lee" → ["A. Smith", "B. Jones", "C. Lee"] */
/**
 * The RSS author line can carry affiliations in parentheses, e.g.
 * "Jakob Ehring (Academia Sinica IoP, MPI Physik), Sajad Abbar (MPI Physik)". Drop those first so the
 * commas inside them don't split one author into several.
 */
export function splitAuthors(s: string) {
  let names = s;
  for (let prev = ""; prev !== names;) {
    prev = names;
    names = names.replace(/\s*\([^()]*\)/g, "");
  }
  return names
    .replace(/[()]/g, "")
    .split(/,\s*(?:and\s+)?|\s+and\s+/)
    .map((a) => detexName(clean(a)))
    .filter(Boolean);
}

/**
 * fetch that retries once, briefly, when arXiv says it's busy (429/503). arXiv rate limits per IP
 * for minutes at a time, so long backoffs just make the button hang; better to fail fast and say so.
 */
async function politeFetch(url: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
    if (res.ok) return res;
    const busy = res.status === 429 || res.status === 503;
    if (!busy || attempt >= 2) {
      throw new Error(
        busy
          ? 'arXiv is rate-limiting requests from this computer right now. Wait a few minutes and try again ("Today" uses a different feed and usually still works).'
          : `arXiv returned ${res.status}`,
      );
    }
    await sleep(3000);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rssParser = new XMLParser({ isArray: (name) => name === "item" || name === "category" });

async function queryApi(params: Record<string, string>): Promise<ArxivPaper[]> {
  const res = await politeFetch(`${ARXIV_API}?${new URLSearchParams(params)}`);

  const feed = parser.parse(await res.text())?.feed;
  const entries: AtomEntry[] = feed?.entry ?? [];

  return entries.map((e) => {
    const rawId = String(e.id).split("/abs/")[1] ?? String(e.id);
    const match = rawId.match(/^(.*?)(v\d+)?$/);
    const links = e.link ?? [];
    return {
      id: match?.[1] ?? rawId,
      version: match?.[2] ?? null,
      title: clean(String(e.title)),
      abstract: clean(String(e.summary)),
      authors: (e.author ?? []).map((a) => detexName(clean(String(a.name)))),
      primaryCategory: e["arxiv:primary_category"]?.["@_term"] ?? null,
      categories: (e.category ?? []).map((c) => c["@_term"]),
      absUrl: links.find((l) => l["@_rel"] === "alternate")?.["@_href"] ?? `https://arxiv.org/abs/${rawId}`,
      pdfUrl: links.find((l) => l["@_title"] === "pdf")?.["@_href"] ?? null,
      publishedAt: new Date(e.published),
      updatedAt: e.updated ? new Date(e.updated) : null,
    };
  });
}

const authorCache = new Map<string, { at: number; papers: ArxivPaper[] }>();

/**
 * An author's most recent arXiv papers (any category). arXiv's author search matches
 * "surname_initial", so results are filtered to authors with the same surname and first initial.
 */
export async function fetchAuthorRecent(name: string, max = 12): Promise<ArxivPaper[]> {
  const ascii = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const tokens = (s: string) => ascii(s).replace(/[.,]/g, " ").split(/\s+/).filter(Boolean);
  const parts = tokens(name);
  if (parts.length === 0) return [];
  const surname = parts.at(-1)!;
  const first = parts.length > 1 ? parts[0] : "";
  const initial = first[0]?.toLowerCase() ?? "";
  const key = `${surname}_${first}`.toLowerCase();

  const hit = authorCache.get(key);
  if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.papers;

  // arXiv's "au:Surname_I" form only matches authors recorded exactly as "I. Surname", so it misses
  // most recent papers (which list "John E. Surname"). Search the surname, narrow by first name
  // when we have one, and check surname + first initial ourselves.
  const sameAuthor = (a: string, initialsOnly = false) => {
    const ap = tokens(a);
    if (ap.at(-1)?.toLowerCase() !== surname.toLowerCase()) return false;
    if (!initial) return true;
    if (ap[0]?.[0]?.toLowerCase() !== initial) return false;
    if (initialsOnly) return ap[0].length === 1;
    return ap[0].length === 1 || ap[0].toLowerCase() === first.toLowerCase();
  };
  const params = (q: string, n: number) => ({
    search_query: q,
    sortBy: "submittedDate",
    sortOrder: "descending",
    max_results: String(n),
  });

  const byId = new Map<string, ArxivPaper>();
  const fullFirst = first.length > 1;
  const primary = await queryApi(
    params(fullFirst ? `au:${surname} AND au:${first}` : `au:${surname}`, fullFirst ? max * 2 : 100),
  );
  for (const p of primary) if (p.authors.some((a) => sameAuthor(a))) byId.set(p.id, p);

  // Papers that only give their initial ("J. Surname") don't match the first-name search.
  if (fullFirst && byId.size < max) {
    try {
      await sleep(3000); // arXiv asks for 3 s between API requests
      for (const p of await queryApi(params(`au:${surname}`, 100))) {
        if (!byId.has(p.id) && p.authors.some((a) => sameAuthor(a, true))) byId.set(p.id, p);
      }
    } catch {
      // Rate-limited on the second request: the first-name results are still useful.
    }
  }

  const papers = [...byId.values()].sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime()).slice(0, max);
  authorCache.set(key, { at: Date.now(), papers });
  return papers;
}
