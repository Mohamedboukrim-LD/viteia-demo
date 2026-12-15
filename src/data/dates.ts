/* Dates for the "When" filter (local time, yyyy-mm-dd) */

export type DateRange = { from: string; to: string };

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** yyyy-mm-dd, local time */
export const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const dateOf = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const SHORT = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;

/** "12–18 Feb", "28 Feb – 3 Mar", "12 Feb" */
export function rangeLabel({ from, to }: DateRange): string {
  const a = dateOf(from);
  const b = dateOf(to);
  if (from === to) return SHORT(a);
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) return `${a.getDate()}–${SHORT(b)}`;
  return `${SHORT(a)} – ${SHORT(b)}`;
}

export const daysBetween = (from: string, to: string) => Math.round((dateOf(to).getTime() - dateOf(from).getTime()) / 86_400_000) + 1;
