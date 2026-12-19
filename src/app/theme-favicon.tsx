"use client";

import { useEffect } from "react";
import { planetMarkup } from "./icons";

/** Recolours the browser-tab planet to match the current theme (and follows theme changes). */
export function ThemeFavicon() {
  useEffect(() => {
    const root = document.documentElement;
    const update = () => {
      const css = getComputedStyle(root);
      const v = (i: number) => css.getPropertyValue(`--ramp-${i}`).trim();
      if (!v(0)) return;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${planetMarkup({ tile: v(0), bands: v(3), planet: v(4), ring: v(5) })}</svg>`;
      const href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
      const links = document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]');
      if (links.length === 0) {
        const link = Object.assign(document.createElement("link"), { rel: "icon", type: "image/svg+xml", href });
        document.head.append(link);
      }
      links.forEach((l) => {
        if (l.href !== href) l.href = href;
      });
    };
    update();
    const mo = new MutationObserver(update);
    mo.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  return null;
}
