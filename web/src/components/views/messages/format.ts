import type { MessageEntry } from "@/server/view-types";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** A local calendar day key, "2026-12-08". */
export const dayKey = (iso: string): string => ymd(new Date(iso));

export function dayLabel(key: string, now: Date = new Date()): string {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const back = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - dt.getTime()) / 864e5);
  if (back === 0) return "Today";
  if (back === 1) return "Yesterday";
  return `${DOW[dt.getDay()]} ${d} ${MON[m - 1]}${y === now.getFullYear() ? "" : ` ${y}`}`;
}

export const timeLabel = (iso: string): string => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function groupByDay(entries: readonly MessageEntry[]): Array<{ key: string; entries: MessageEntry[] }> {
  const out: Array<{ key: string; entries: MessageEntry[] }> = [];
  for (const e of entries) {
    const key = dayKey(e.at);
    const last = out[out.length - 1];
    if (last && last.key === key) last.entries.push(e);
    else out.push({ key, entries: [e] });
  }
  return out;
}

export const searchTerms = (q: string): string[] => q.trim().toLowerCase().split(/\s+/).filter(Boolean);

/** Splits text on the search words so the caller can mark the hits. Odd indexes are hits. */
export function splitHits(text: string, terms: readonly string[]): string[] {
  if (!terms.length) return [text];
  const re = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return text.split(re);
}

/** The instant a local day (YYYY-MM-DD) starts, as an ISO string. This is what the server gets for a jump. */
export function localMidnight(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toISOString();
}

/** Choices for "Jump to": values are local-midnight instants. */
export function jumpChoices(now: Date = new Date()): Array<{ value: string; label: string }> {
  const day = (back: number) => localMidnight(ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back)));
  const sinceMonday = (now.getDay() + 6) % 7;
  return [
    { value: day(0), label: "Today" },
    { value: day(1), label: "Yesterday" },
    { value: day(sinceMonday), label: "This week" },
    { value: day(sinceMonday + 7), label: "Last week" },
    { value: day(14), label: "2 weeks ago" },
    { value: day(30), label: "A month ago" },
  ];
}
