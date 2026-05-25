export const IDEA_STATUSES = [
  'new',
  'under_review',
  'planned',
  'in_progress',
  'completed',
  'declined',
] as const;

export type IdeaStatus = (typeof IDEA_STATUSES)[number];

export const IDEA_STATUS_CONFIG: Record<
  IdeaStatus,
  { label: string; dot: string; badgeClassName: string }
> = {
  new: {
    label: 'New',
    dot: 'bg-blue-500',
    badgeClassName: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
  },
  under_review: {
    label: 'Under Review',
    dot: 'bg-yellow-500',
    badgeClassName: 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20',
  },
  planned: {
    label: 'Planned',
    dot: 'bg-purple-500',
    badgeClassName: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
  },
  in_progress: {
    label: 'In Progress',
    dot: 'bg-orange-500',
    badgeClassName: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
  },
  completed: {
    label: 'Completed',
    dot: 'bg-green-500',
    badgeClassName: 'bg-green-500/10 text-green-500 border-green-500/20',
  },
  declined: {
    label: 'Declined',
    dot: 'bg-red-500',
    badgeClassName: 'bg-red-500/10 text-red-500 border-red-500/20',
  },
};

export const IDEA_STATUS_OPTIONS = IDEA_STATUSES.map((value) => ({
  value,
  label: IDEA_STATUS_CONFIG[value].label,
}));

export const IDEA_STATUS_FILTERS: {
  label: string;
  value: IdeaStatus | null;
  dot?: string;
}[] = [
  { label: 'All', value: null },
  ...IDEA_STATUSES.map((value) => ({
    label: IDEA_STATUS_CONFIG[value].label,
    value,
    dot: IDEA_STATUS_CONFIG[value].dot,
  })),
];
