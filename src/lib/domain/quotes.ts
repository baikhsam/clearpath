import type { AdField } from "./types";

const normChar = (c: string) =>
  c.replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/[–—]/g, "-").toLowerCase();

/** Normalizes text and keeps a map from each normalized character back to the original index. */
function normalize(text: string): { norm: string; map: number[] } {
  let norm = "";
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      if (norm.endsWith(" ") || norm === "") continue;
      norm += " ";
    } else {
      norm += normChar(ch);
    }
    map.push(i);
  }
  return { norm, map };
}

/**
 * Finds a quote in the ad, ignoring case, spacing and curly quotes.
 * Returns the exact original text, or null if the quote isn't in the ad.
 */
export function findQuote(fields: AdField[], quote: string): { field: string; text: string } | null {
  const q = normalize(quote.trim()).norm.trim();
  if (!q) return null;
  for (const f of fields) {
    const { norm, map } = normalize(f.text);
    const at = norm.indexOf(q);
    if (at === -1) continue;
    const start = map[at];
    const end = map[at + q.length - 1] + 1;
    return { field: f.name, text: f.text.slice(start, end) };
  }
  return null;
}

/** How many times a quote appears in the whole ad, matched the same way as findQuote. */
export function countQuote(fields: AdField[], quote: string): number {
  const q = normalize(quote.trim()).norm.trim();
  if (!q) return 0;
  let n = 0;
  for (const f of fields) {
    const { norm } = normalize(f.text);
    for (let at = norm.indexOf(q); at !== -1; at = norm.indexOf(q, at + 1)) n++;
  }
  return n;
}

export const quotesMatch = (a?: string, b?: string) => {
  if (!a || !b) return false;
  const x = normalize(a).norm.trim();
  const y = normalize(b).norm.trim();
  return x.includes(y) || y.includes(x);
};
