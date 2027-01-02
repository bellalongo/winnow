/**
 * arXiv sometimes gives author names in TeX accent code ("L\'opez", "Arg{\"u}elles", "B{ö}ser").
 * Turn them into plain Unicode ("López", "Argüelles", "Böser").
 */
const ACCENTS: Record<string, string> = {
  "'": "\u0301",
  "`": "\u0300",
  "^": "\u0302",
  '"': "\u0308",
  "~": "\u0303",
  "=": "\u0304",
  ".": "\u0307",
  u: "\u0306",
  v: "\u030C",
  H: "\u030B",
  c: "\u0327",
  k: "\u0328",
  r: "\u030A",
  d: "\u0323",
  b: "\u0331",
};
const LETTERS: Record<string, string> = {
  o: "ø",
  O: "Ø",
  aa: "å",
  AA: "Å",
  ae: "æ",
  AE: "Æ",
  oe: "œ",
  OE: "Œ",
  ss: "ß",
  l: "ł",
  L: "Ł",
  i: "i",
  j: "j",
};
// The accented letter: "e", "{e}", "\i", "{\i}" (dotless i, accented as í).
const BASE = String.raw`(?:\{\s*(\\[ij]|[A-Za-z])\s*\}|(\\[ij]|[A-Za-z]))`;
const SYMBOL_ACCENT = new RegExp(String.raw`\\(['\x60^"~=.])\s*` + BASE, "g");
// Letter accents (\v, \c, ...) need braces or a space before the letter: "\v{c}", "\v c".
const LETTER_ACCENT = new RegExp(
  String.raw`\\([uvHckrdb])(?:\s*\{\s*(\\[ij]|[A-Za-z])\s*\}|\s+(\\[ij]|[A-Za-z]))`,
  "g",
);

export function detexName(name: string): string {
  if (!/[\\{}]/.test(name)) return name;
  const accent = (_: string, mark: string, braced?: string, bare?: string) => {
    const base = (braced ?? bare ?? "").replace(/^\\/, "");
    return base + ACCENTS[mark];
  };
  return name
    .replace(SYMBOL_ACCENT, accent)
    .replace(LETTER_ACCENT, accent)
    .replace(/\\(aa|AA|ae|AE|oe|OE|ss|o|O|l|L|i|j)(?![A-Za-z])\s*(?:\{\})?/g, (_, l: string) => LETTERS[l])
    .replace(/[{}]/g, "")
    .replace(/\\(?=[A-Za-z])/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .normalize("NFC");
}
