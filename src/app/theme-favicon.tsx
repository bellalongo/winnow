"use client";

import { useEffect } from "react";
import { planetCursorMarkup, planetMarkup } from "./icons";

/**
 * Recolours the browser-tab planet to match the current theme and light/dark mode (and follows changes).
 * Also sets --cursor-busy: the same planet as the mouse cursor while something is loading.
 */
export function ThemeFavicon() {
  useEffect(() => {
    const root = document.documentElement;
    const update = () => {
      const css = getComputedStyle(root);
      // Browsers hand back --planet-* already resolved to a colour; follow a var(--ramp-n) just in case.
      const v = (name: string) => {
        const value = css.getPropertyValue(`--planet-${name}`).trim();
        const ref = value.match(/var\((--ramp-\d)\)/)?.[1];
        return ref ? css.getPropertyValue(ref).trim() : value;
      };
      if (!v("tile")) return;
      const colours = { tile: v("tile"), bands: v("bands"), planet: v("body"), ring: v("ring") };
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${planetMarkup(colours)}</svg>`;
      const href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
      const links = document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]');
      if (links.length === 0) {
        const link = Object.assign(document.createElement("link"), { rel: "icon", type: "image/svg+xml", href });
        document.head.append(link);
      }
      links.forEach((l) => {
        if (l.href !== href) l.href = href;
      });
      const cursor = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 32 32">${planetCursorMarkup({ ...colours, outline: v("tile") })}</svg>`;
      root.style.setProperty(
        "--cursor-busy",
        `url("data:image/svg+xml,${encodeURIComponent(cursor)}") 14 14, progress`,
      );
    };
    update();
    const mo = new MutationObserver(update);
    mo.observe(root, { attributes: true, attributeFilter: ["data-theme", "data-mode"] });
    // "Match system" follows the OS switching between light and dark.
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    dark.addEventListener("change", update);
    return () => {
      mo.disconnect();
      dark.removeEventListener("change", update);
    };
  }, []);
  return null;
}
