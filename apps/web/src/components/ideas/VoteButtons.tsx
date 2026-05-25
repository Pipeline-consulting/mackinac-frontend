import { ChevronUp, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useVote } from '@/hooks/useVote';

interface VoteButtonsProps {
  ideaId: string;
  voteCount: number;
  userVote: number | null;
  compact?: boolean;
}

export function VoteButtons({ ideaId, voteCount, userVote, compact = false }: VoteButtonsProps) {
  const vote = useVote();

  const handleUpvote = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (userVote === 1) {
      vote.mutate({ ideaId, voteType: null });
    } else {
      vote.mutate({ ideaId, voteType: 1 });
    }
  };

  const handleDownvote = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (userVote === -1) {
      vote.mutate({ ideaId, voteType: null });
    } else {
      vote.mutate({ ideaId, voteType: -1 });
    }
  };

  if (compact) {
    return (
      <div className="flex items-center gap-1">
        <button
          onClick={handleUpvote}
          disabled={vote.isPending}
          className={cn(
            'p-0.5 rounded hover:bg-muted transition-colors',
            userVote === 1 && 'text-green-500'
          )}
        >
          <ChevronUp className="h-4 w-4" />
        </button>
        <span className={cn(
          'text-xs font-semibold min-w-[16px] text-center',
          voteCount > 0 && 'text-green-500',
          voteCount < 0 && 'text-red-500'
        )}>
          {voteCount}
        </span>
        <button
          onClick={handleDownvote}
          disabled={vote.isPending}
          className={cn(
            'p-0.5 rounded hover:bg-muted transition-colors',
            userVote === -1 && 'text-red-500'
          )}
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-0.5">
      <button
        onClick={handleUpvote}
        disabled={vote.isPending}
        className={cn(
          'p-1 rounded hover:bg-muted transition-colors',
          userVote === 1 && 'text-green-500'
        )}
      >
        <ChevronUp className="h-5 w-5" />
      </button>
      <span className={cn(
        'text-sm font-semibold min-w-[24px] text-center',
        voteCount > 0 && 'text-green-500',
        voteCount < 0 && 'text-red-500'
      )}>
        {voteCount}
      </span>
      <button
        onClick={handleDownvote}
        disabled={vote.isPending}
        className={cn(
          'p-1 rounded hover:bg-muted transition-colors',
          userVote === -1 && 'text-red-500'
        )}
      >
        <ChevronDown className="h-5 w-5" />
      </button>
    </div>
  );
}
