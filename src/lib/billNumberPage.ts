/** Where a bare bill-number page splits between exact matches and the rest. */
export function billNumberPageWindow(
  page: number,
  pageSize: number,
  exactCount: number
) {
  const from = page * pageSize;
  const to = from + pageSize - 1;
  const exactOnThisPage = Math.max(0, Math.min(to + 1, exactCount) - from);
  const residualNeed = pageSize - exactOnThisPage;
  const residualFrom = Math.max(0, from - exactCount);

  return {
    exactRange: { from, to },
    exactOnThisPage,
    residualNeed,
    residualFrom,
    residualTo:
      residualNeed > 0 ? residualFrom + residualNeed - 1 : residualFrom,
  };
}
