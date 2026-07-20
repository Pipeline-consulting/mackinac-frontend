export function getStartOfTodayISO(referenceDate: Date = new Date()): string {
  const startOfToday = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  return startOfToday.toISOString();
}

export function getLast7DaysCutoffISO(referenceDate: Date = new Date()): string {
  const cutoff = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() - 6
  );
  return cutoff.toISOString();
}
