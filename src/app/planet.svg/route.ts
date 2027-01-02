import { planetMarkup } from "../icons";

/**
 * The browser-tab icon, drawn in your theme's colours. The page saves them in the `winnow-icon` cookie
 * (see theme-favicon.tsx), so the icon is right from the first moment of a page load, in bookmarks,
 * and in browsers that ignore icons changed by the page. No cookie yet: the default Twilight planet.
 */
const DEFAULT = { tile: "#3f2651", ring: "#f6d3a9", planet: "#f0a097", bands: "#d97f86" };
const HEX = /^[0-9a-f]{6}$/i;

export function GET(request: Request) {
  const raw = request.headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((c) => c.startsWith("winnow-icon="))
    ?.slice("winnow-icon=".length);
  const parts = decodeURIComponent(raw ?? "").split(",");
  const colours =
    parts.length === 4 && parts.every((p) => HEX.test(p))
      ? { tile: `#${parts[0]}`, bands: `#${parts[1]}`, planet: `#${parts[2]}`, ring: `#${parts[3]}` }
      : DEFAULT;
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${planetMarkup(colours)}</svg>`, {
    headers: {
      "Content-Type": "image/svg+xml",
      // Differs per person and changes with the theme: check back each time.
      "Cache-Control": "private, no-cache",
      Vary: "Cookie",
    },
  });
}
