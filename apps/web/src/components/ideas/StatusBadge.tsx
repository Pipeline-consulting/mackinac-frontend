import { cn } from '@/lib/utils';

interface StatusBadgeProps {
  status: 'new' | 'under_review' | 'planned' | 'in_progress' | 'completed' | 'declined';
  className?: string;
}

const statusConfig = {
  new: { label: 'New', className: 'bg-blue-500/10 text-blue-500 border-blue-500/20' },
  under_review: { label: 'Under Review', className: 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20' },
  planned: { label: 'Planned', className: 'bg-purple-500/10 text-purple-500 border-purple-500/20' },
  in_progress: { label: 'In Progress', className: 'bg-orange-500/10 text-orange-500 border-orange-500/20' },
  completed: { label: 'Completed', className: 'bg-green-500/10 text-green-500 border-green-500/20' },
  declined: { label: 'Declined', className: 'bg-red-500/10 text-red-500 border-red-500/20' },
};

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = statusConfig[status];

  return (
    <span className={cn(
      'inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-full border',
      config.className,
      className
    )}>
      {config.label}
    </span>
  );
}
