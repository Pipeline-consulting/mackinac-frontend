import { cn } from '@/lib/utils';
import { IDEA_STATUS_CONFIG, type IdeaStatus } from '@/constants/ideaStatus';

interface StatusBadgeProps {
  status: IdeaStatus;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = IDEA_STATUS_CONFIG[status];

  return (
    <span className={cn(
      'inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-full border',
      config.badgeClassName,
      className
    )}>
      {config.label}
    </span>
  );
}
