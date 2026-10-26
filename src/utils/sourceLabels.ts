/**
 * Maps a document's real Mongo `source` value (from
 * `mackinac_research_docs.source`, which matches `sources.name`) to a short
 * badge label and Tailwind classes. Keyed by exact, full source name —
 * no substring/heuristic matching, since that's what caused Recently
 * Viewed badges to be wrong or missing for Publications and Constitution
 * documents.
 */
const SOURCE_BADGE_LABELS: Record<string, string> = {
  'Michigan Administrative Code': 'Admin Code',
  'Michigan Compiled Laws': 'Compiled Laws',
  'Mackinac Website Publications/Articles': 'Publication',
  'Michigan Constitution Archive': 'Constitution',
  'Michigan Attorney General Opinions': 'AG Opinion',
  'Michigan House and Senate Fiscal Agency Analyses': 'Fiscal analysis',
  'Michigan Legislature Bills': 'Bill',
  'Michigan Historical Session Laws': 'Session Law (Historical)',
  'Michigan Court Opinions': 'Court Opinion',
};

const SOURCE_BADGE_STYLES: Record<string, string> = {
  'Michigan Administrative Code': 'bg-shakespeare-100 text-shakespeare-700',
  'Michigan Compiled Laws': 'bg-amber-100 text-amber-700',
  'Mackinac Website Publications/Articles': 'bg-emerald-100 text-emerald-700',
  'Michigan Constitution Archive': 'bg-purple-100 text-purple-700',
  'Michigan Attorney General Opinions': 'bg-rose-100 text-rose-700',
  'Michigan House and Senate Fiscal Agency Analyses': 'bg-sky-100 text-sky-700',
  'Michigan Legislature Bills': 'bg-indigo-100 text-indigo-700',
  'Michigan Historical Session Laws': 'bg-stone-100 text-stone-700',
  'Michigan Court Opinions': 'bg-cyan-100 text-cyan-800',
};

const DEFAULT_BADGE_STYLE = 'bg-muted text-muted-foreground';

export function getSourceBadge(sourceName: string | undefined): { label: string; className: string } {
  if (!sourceName) {
    return { label: 'Unknown', className: DEFAULT_BADGE_STYLE };
  }
  return {
    label: SOURCE_BADGE_LABELS[sourceName] ?? sourceName,
    className: SOURCE_BADGE_STYLES[sourceName] ?? DEFAULT_BADGE_STYLE,
  };
}
