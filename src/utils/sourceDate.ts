/**
 * The date shown beside a source in the chat's Sources list (PIP-222), so a
 * reader can tell an old source from a new one. The backend sends it on the
 * source's metadata as `published_date` ("2014-03-04" or "2014", or null when
 * unknown), `published_precision` ("day" | "year") and `published_kind`
 * (what the date is: "published", "issued", "filed", "introduced",
 * "analysis" or "enacted"). Only "introduced" changes the wording
 * ("Introduced Mar 4, 2025"); every other kind shows the bare date.
 *
 * - No `published_kind`: no label. Compiled Laws and Administrative Code
 *   sections are current law with no date, and sources saved before dates
 *   were sent have none to show. A raw `published_date` copied from search
 *   metadata (older and classic-chat sources) is not read.
 * - `published_date: null`, or a value that is not a real date: "Date unknown".
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

interface SourceLike {
  metadata?: Record<string, unknown> | null;
}

/** Whether a year, month and day name a day on the calendar (no "2014-02-30"). */
function isCalendarDay(year: number, month: number, date: number): boolean {
  const day = new Date(Date.UTC(year, month - 1, date));
  return day.getUTCFullYear() === year && day.getUTCMonth() === month - 1 && day.getUTCDate() === date;
}

/**
 * A calendar date as written ("Mar 4, 2014"), never shifted by time zone:
 * a publication date is a day, not a moment. A day that does not exist
 * ("2014-13-45") is no date rather than a bare year, so it reads "Date
 * unknown" instead of passing for a real one.
 */
function calendarDate(value: string, precision: unknown): string | null {
  const day = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (precision !== "year" && day) {
    const month = Number(day[2]);
    const date = Number(day[3]);
    return isCalendarDay(Number(day[1]), month, date) ? `${MONTHS[month - 1]} ${date}, ${day[1]}` : null;
  }
  const year = /^(\d{4})/.exec(value);
  return year ? year[1] : null;
}

/** The label for a source's date, or null when it shows none. */
export function sourceDateLabel(source: SourceLike | null | undefined): string | null {
  const metadata = source?.metadata;
  if (!metadata || typeof metadata.published_kind !== "string") return null;
  const value = metadata.published_date;
  if (typeof value !== "string" || !value.trim()) return "Date unknown";
  const shown = calendarDate(value.trim(), metadata.published_precision);
  if (!shown) return "Date unknown";
  return metadata.published_kind === "introduced" ? `Introduced ${shown}` : shown;
}
