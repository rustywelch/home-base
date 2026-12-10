/**
 * Date helpers. All dates are ISO calendar strings (YYYY-MM-DD) in the local
 * calendar. We deliberately avoid timezone math: a maintenance due date is a
 * calendar day, not an instant, so we parse and format in UTC to keep the
 * arithmetic stable regardless of the machine's timezone.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Parse an ISO date (YYYY-MM-DD) into a UTC timestamp at midnight. */
export function parseIsoDate(iso: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) {
    throw new Error(`Not an ISO date (YYYY-MM-DD): ${iso}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ts = Date.UTC(year, month - 1, day);
  // Reject impossible dates like 2026-02-30 by round-tripping.
  const check = new Date(ts);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Not a real calendar date: ${iso}`);
  }
  return ts;
}

/** Format a UTC timestamp back to an ISO date string. */
export function formatIsoDate(ts: number): string {
  const d = new Date(ts);
  const year = String(d.getUTCFullYear()).padStart(4, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Today's date as an ISO string, using the local calendar day. */
export function todayIso(now: Date = new Date()): string {
  return formatIsoDate(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
  );
}

/** Add whole days to an ISO date. */
export function addDays(iso: string, days: number): string {
  return formatIsoDate(parseIsoDate(iso) + days * DAY_MS);
}

/**
 * Add whole months to an ISO date, clamping the day to the end of the target
 * month. Jan 31 + 1 month is Feb 28 (or 29 in a leap year), not Mar 3.
 */
export function addMonths(iso: string, months: number): string {
  const base = parseIsoDate(iso);
  const d = new Date(base);
  const targetYear = d.getUTCFullYear();
  const targetMonth = d.getUTCMonth() + months;
  const targetDay = d.getUTCDate();
  // Day 0 of the next month is the last day of the target month.
  const lastDayOfTarget = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(targetDay, lastDayOfTarget);
  return formatIsoDate(Date.UTC(targetYear, targetMonth, clampedDay));
}

/** Whole days from `fromIso` to `toIso`. Positive when `toIso` is later. */
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((parseIsoDate(toIso) - parseIsoDate(fromIso)) / DAY_MS);
}

/** True when `a` is on or before `b`. */
export function isOnOrBefore(a: string, b: string): boolean {
  return parseIsoDate(a) <= parseIsoDate(b);
}

/** True when `a` is strictly before `b`. */
export function isBefore(a: string, b: string): boolean {
  return parseIsoDate(a) < parseIsoDate(b);
}