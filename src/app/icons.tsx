/** Small inline icons (no emoji). They inherit size from `className` and color from `currentColor`/`fill`. */
type IconProps = { className?: string; fill?: string; title?: string };

export function CommentIcon({ className = "h-4 w-4", fill = "none", title }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden={!title} role={title ? "img" : undefined}>
      {title && <title>{title}</title>}
      <path
        d="M4 3.5h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H9.2L5.6 17.3a.6.6 0 0 1-1-.47V14.5H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z"
        fill={fill}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M6 7.5h8M6 10.5h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function StickyIcon({ className = "h-4 w-4", fill = "none", title }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden={!title} role={title ? "img" : undefined}>
      {title && <title>{title}</title>}
      <path
        d="M4 2.75h12A1.25 1.25 0 0 1 17.25 4v8.5l-4.75 4.75H4A1.25 1.25 0 0 1 2.75 16V4A1.25 1.25 0 0 1 4 2.75Z"
        fill={fill}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M17.25 12.5H13.5a1 1 0 0 0-1 1v3.75"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Five-point star: outlined, or filled when `filled`. */
export function StarIcon({ className = "h-5 w-5", filled = false }: { className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        d="M12 2.8l2.75 5.82 6.37.8-4.68 4.4 1.2 6.3L12 17.03l-5.64 3.09 1.2-6.3-4.68-4.4 6.37-.8L12 2.8Z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Winnow's ringed planet, coloured from the current theme and mode (see --planet-* in globals.css). */
export function PlanetIcon({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="7" fill="var(--planet-tile)" />
      <g transform="rotate(-20 16 16)">
        <path
          d="M3.5 16a12.5 4 0 0 1 25 0"
          fill="none"
          stroke="var(--planet-ring)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="16" cy="16" r="7.5" fill="var(--planet-body)" />
        <path d="M9.2 13.6h13.6M8.6 17.4h14.8" stroke="var(--planet-bands)" strokeWidth="1.3" strokeLinecap="round" />
        <path
          d="M28.5 16a12.5 4 0 0 1-25 0"
          fill="none"
          stroke="var(--planet-ring)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

/**
 * The planet alone (no tile), for the "busy" cursor. `outline` traces it so it shows on any background.
 * Drawn on a 32×32 grid like the icon.
 */
export function planetCursorMarkup(c: { bands: string; planet: string; ring: string; outline: string }) {
  const ring = (d: string) =>
    `<path d="${d}" fill="none" stroke="${c.outline}" stroke-width="4.4" stroke-linecap="round"/>` +
    `<path d="${d}" fill="none" stroke="${c.ring}" stroke-width="2.2" stroke-linecap="round"/>`;
  return (
    `<g transform="rotate(-20 16 16)">` +
    ring("M3.5 16a12.5 4 0 0 1 25 0") +
    `<circle cx="16" cy="16" r="8.4" fill="${c.outline}"/>` +
    `<circle cx="16" cy="16" r="7.5" fill="${c.planet}"/>` +
    `<path d="M9.2 13.6h13.6M8.6 17.4h14.8" stroke="${c.bands}" stroke-width="1.3" stroke-linecap="round"/>` +
    ring("M28.5 16a12.5 4 0 0 1-25 0") +
    `</g>`
  );
}

/** The same planet as SVG text, in the given colours, for the browser-tab icon (keep in step with PlanetIcon). */
export function planetMarkup(c: { tile: string; bands: string; planet: string; ring: string }) {
  return (
    `<rect width="32" height="32" rx="7" fill="${c.tile}"/>` +
    `<g transform="rotate(-20 16 16)">` +
    `<path d="M3.5 16a12.5 4 0 0 1 25 0" fill="none" stroke="${c.ring}" stroke-width="2.2" stroke-linecap="round"/>` +
    `<circle cx="16" cy="16" r="7.5" fill="${c.planet}"/>` +
    `<path d="M9.2 13.6h13.6M8.6 17.4h14.8" stroke="${c.bands}" stroke-width="1.3" stroke-linecap="round"/>` +
    `<path d="M28.5 16a12.5 4 0 0 1-25 0" fill="none" stroke="${c.ring}" stroke-width="2.2" stroke-linecap="round"/>` +
    `</g>`
  );
}
