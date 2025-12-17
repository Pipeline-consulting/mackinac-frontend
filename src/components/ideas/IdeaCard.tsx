import { MessageSquare } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { VoteButtons } from './VoteButtons';
import { StatusBadge } from './StatusBadge';
import { formatDistanceToNow } from 'date-fns';
import { highlightSearchTerm } from '@/utils/textHighlighter';
import type { Idea } from '@/hooks/useIdeas';

interface IdeaCardProps {
  idea: Idea;
  onClick: () => void;
  searchQuery?: string;
  compact?: boolean;
}

export function IdeaCard({ idea, onClick, searchQuery = '', compact = false }: IdeaCardProps) {
  if (compact) {
    return (
      <Card 
        className="p-3 cursor-pointer hover:bg-muted/50 transition-colors"
        onClick={onClick}
      >
        <h3 className="font-medium text-sm line-clamp-2 mb-2">
          {highlightSearchTerm(idea.title, searchQuery)}
        </h3>
        
        {idea.description && (
          <p className="text-xs text-muted-foreground line-clamp-2 mb-2">
            {highlightSearchTerm(idea.description, searchQuery)}
          </p>
        )}
        
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <img
              src={idea.author_avatar || '/default-avatar.jpg'}
              alt=""
              className="h-4 w-4 rounded-full object-cover"
            />
            <span className="truncate max-w-[80px]">{idea.author_name || 'Anonymous'}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-medium">{idea.vote_count > 0 ? `+${idea.vote_count}` : idea.vote_count}</span>
            <div className="flex items-center gap-0.5">
              <MessageSquare className="h-3 w-3" />
              <span>{idea.comment_count}</span>
            </div>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card 
      className="p-4 cursor-pointer hover:bg-muted/50 transition-colors"
      onClick={onClick}
    >
      <div className="flex gap-4">
        <VoteButtons 
          ideaId={idea.id} 
          voteCount={idea.vote_count} 
          userVote={idea.user_vote} 
        />
        
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-medium text-base line-clamp-2">
              {highlightSearchTerm(idea.title, searchQuery)}
            </h3>
            <StatusBadge status={idea.status} />
          </div>
          
          {idea.description && (
            <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
              {highlightSearchTerm(idea.description, searchQuery)}
            </p>
          )}
          
          <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <img
                src={idea.author_avatar || '/default-avatar.jpg'}
                alt=""
                className="h-5 w-5 rounded-full object-cover"
              />
              <span>{idea.author_name || 'Anonymous'}</span>
            </div>
            <span>
              {formatDistanceToNow(new Date(idea.created_at), { addSuffix: true })}
            </span>
            <div className="flex items-center gap-1">
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{idea.comment_count}</span>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
