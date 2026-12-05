const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;

/** "4 min", "3 h", "2 days" */
export function waited(iso: string, now = Date.now()): string {
  const ms = Math.max(0, now - Date.parse(iso));
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / MIN))} min`;
  if (ms < DAY) return `${Math.round(ms / HOUR)} h`;
  const d = Math.round(ms / DAY);
  return `${d} ${d === 1 ? "day" : "days"}`;
}

/** "3 hours ago", "yesterday", "Dec 2" */
export function ago(iso: string, now = Date.now()): string {
  const ms = Math.max(0, now - Date.parse(iso));
  if (ms < MIN) return "just now";
  if (ms < HOUR) { const m = Math.round(ms / MIN); return `${m} minute${m === 1 ? "" : "s"} ago`; }
  if (ms < DAY) { const h = Math.round(ms / HOUR); return `${h} hour${h === 1 ? "" : "s"} ago`; }
  if (ms < 2 * DAY) return "yesterday";
  return shortDate(iso);
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
