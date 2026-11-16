/**
 * The date shown beside a source in the chat's Sources list (PIP-222), so a
 * reader can tell an old source from a new one. The backend sends it on the
 * source's metadata as `published_date` ("2014-03-04" or "2014"),
 * `date_precision` ("day" | "year") and `date_kind` ("published", "issued",
 * "filed", "introduced", "analysis", "enacted").
 *
 * - No `published_date` key: no label. Compiled Laws and Administrative Code
 *   sections are current law with no date, and sources saved before dates
 *   were sent have none to show.
 * - `published_date: null`: "Date unknown".
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

interface SourceLike {
  metadata?: Record<string, unknown> | null;
}

/**
 * A calendar date as written ("Mar 4, 2014"), never shifted by time zone:
 * a publication date is a day, not a moment.
 */
function calendarDate(value: string, precision: unknown): string | null {
  const day = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (precision !== "year" && day) {
    const month = Number(day[2]);
    const date = Number(day[3]);
    if (month >= 1 && month <= 12 && date >= 1 && date <= 31) {
      return `${MONTHS[month - 1]} ${date}, ${day[1]}`;
    }
  }
  const year = /^(\d{4})/.exec(value);
  return year ? year[1] : null;
}

/** The label for a source's date, or null when it shows none. */
export function sourceDateLabel(source: SourceLike | null | undefined): string | null {
  const metadata = source?.metadata;
  if (!metadata || !("published_date" in metadata)) return null;
  const value = metadata.published_date;
  if (typeof value !== "string" || !value.trim()) return "Date unknown";
  const shown = calendarDate(value.trim(), metadata.date_precision);
  if (!shown) return "Date unknown";
  return metadata.date_kind === "introduced" ? `Introduced ${shown}` : shown;
}
