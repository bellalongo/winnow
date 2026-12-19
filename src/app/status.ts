/**
 * Colours for reading status, used the same way everywhere: green = read, orange = to read,
 * blue = in progress.
 * They stay fixed across themes (one shade for light mode, a brighter one for dark) so a status
 * always stands out.
 */
export const STATUS = {
  // Solid, saturated fills so they pop on any theme; a brighter, lighter shade in dark mode.
  readOn:
    "border border-emerald-800 bg-emerald-600 font-bold text-white dark:border-emerald-400/70 dark:bg-emerald-700 dark:text-emerald-50",
  queuedOn:
    "border border-orange-700 bg-orange-500 font-bold text-orange-950 dark:border-orange-500 dark:bg-orange-300 dark:text-orange-950",
  queuedOff:
    "border border-orange-500 text-orange-700 hover:bg-orange-100 dark:border-orange-300 dark:text-orange-200 dark:hover:bg-orange-300/15",
  progressOn:
    "border border-sky-800 bg-sky-600 font-bold text-white dark:border-sky-400/70 dark:bg-sky-700 dark:text-sky-50",
  progressOff:
    "border border-sky-600 text-sky-800 hover:bg-sky-100 dark:border-sky-300 dark:text-sky-200 dark:hover:bg-sky-300/15",
  off: "border border-line hover:bg-chip",
} as const;

export type BadgeTone = "read" | "queued" | "progress" | "default";

export const BADGE_TONES: Record<BadgeTone, string> = {
  read: STATUS.readOn,
  queued: STATUS.queuedOn,
  progress: STATUS.progressOn,
  default: "bg-accent-soft text-accent",
};
