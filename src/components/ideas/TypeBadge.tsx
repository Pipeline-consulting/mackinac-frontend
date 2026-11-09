import { cn } from '@/lib/utils';
import { IDEA_TYPE_CONFIG, kudosAreaLabel, type IdeaType } from '@/constants/ideaType';
import { IDEA_TYPE_ICONS } from './ideaTypeIcons';

interface TypeBadgeProps {
  type: IdeaType;
  /** A kudos shows the part of the app it is about. */
  area?: string | null;
  className?: string;
}

/** What a feedback item is: an idea, a bug, or a kudos (PIP-394). */
export function TypeBadge({ type, area, className }: TypeBadgeProps) {
  const config = IDEA_TYPE_CONFIG[type];
  const Icon = IDEA_TYPE_ICONS[type];
  const areaLabel = type === 'kudos' ? kudosAreaLabel(area) : null;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full border whitespace-nowrap',
        config.badgeClassName,
        className
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {config.label}
      {areaLabel && <span className="font-normal opacity-80">· {areaLabel}</span>}
    </span>
  );
}
