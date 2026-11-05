/**
 * Feedback portal types (PIP-394). A kudos shares what went well, next to
 * ideas and bugs. Keep the values in step with the `ideas_type_check` and
 * `ideas_area_check` constraints (migration 20261105120000_feedback_kudos).
 */
export const IDEA_TYPES = ['idea', 'bug', 'kudos'] as const;

export type IdeaType = (typeof IDEA_TYPES)[number];

/** `label` names the type; `noun` is how messages refer to one ("delete this bug report"). Icons are in components/ideas/ideaTypeIcons.ts. */
export const IDEA_TYPE_CONFIG: Record<IdeaType, { label: string; noun: string; badgeClassName: string }> = {
  idea: {
    label: 'Idea',
    noun: 'idea',
    badgeClassName: 'bg-muted text-muted-foreground border-border',
  },
  bug: {
    label: 'Bug',
    noun: 'bug report',
    badgeClassName: 'bg-muted text-muted-foreground border-border',
  },
  kudos: {
    label: 'Kudos',
    noun: 'kudos',
    badgeClassName: 'bg-green-500/10 text-green-600 border-green-500/20 dark:text-green-400',
  },
};

/** The part of the app a kudos can be about. */
export const KUDOS_AREAS = [
  { value: 'ai_answers', label: 'AI answers' },
  { value: 'search', label: 'Search & Library' },
  { value: 'projects', label: 'Projects' },
  { value: 'bill_tracker', label: 'Bill Tracker' },
  { value: 'agents', label: 'Agents' },
  { value: 'other', label: 'Something else' },
] as const;

export type KudosArea = (typeof KUDOS_AREAS)[number]['value'];

/** A stored type, read safely: anything unknown is an idea, as the column defaults. */
export function ideaType(value: unknown): IdeaType {
  return (IDEA_TYPES as readonly unknown[]).includes(value) ? (value as IdeaType) : 'idea';
}

/** The label for a stored area, or null when there is none or it is unknown. */
export function kudosAreaLabel(value: unknown): string | null {
  return KUDOS_AREAS.find((area) => area.value === value)?.label ?? null;
}
