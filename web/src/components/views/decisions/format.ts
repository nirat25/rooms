/** "18 Feb". UTC, so the server and the browser print the same text. */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  // A no-break space keeps "27 Nov" on one line.
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).replace(" ", "\u00a0");
}
