import { MessageSquare } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { VoteButtons } from './VoteButtons';
import { StatusBadge } from './StatusBadge';
import { TypeBadge } from './TypeBadge';
import { isKudos } from '@/utils/feedbackFilters';
import { formatDistanceToNow } from 'date-fns';
import { highlightSearchTerm } from '@/utils/textHighlighter';
import type { Idea } from '@/hooks/useIdeas';

function getDisplayText(description: string | null): string {
  if (!description) return '';
  let text = description;
  const cut = Math.min(
    text.includes('**Screen Recording:**') ? text.indexOf('**Screen Recording:**') : Infinity,
    text.includes('**Screenshots:**') ? text.indexOf('**Screenshots:**') : Infinity,
    text.includes('**Page:**') ? text.indexOf('**Page:**') : Infinity,
  );
  return (cut < Infinity ? text.slice(0, cut) : text).trim();
}

interface IdeaCardProps {
  idea: Idea;
  onClick: () => void;
  searchQuery?: string;
}

export function IdeaCard({ idea, onClick, searchQuery = '' }: IdeaCardProps) {
  return (
    <Card 
      className="p-4 cursor-pointer hover:bg-muted/50 transition-colors"
      onClick={onClick}
    >
      <div className="flex gap-4">
        {/* A kudos is praise, not a request, so it is not voted on or ranked (PIP-394). */}
        {!isKudos(idea) && (
          <VoteButtons 
            ideaId={idea.id} 
            voteCount={idea.vote_count} 
            userVote={idea.user_vote} 
          />
        )}
        
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm line-clamp-3 flex-1">
              {highlightSearchTerm(getDisplayText(idea.description), searchQuery)}
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              <TypeBadge type={idea.type} area={idea.area} />
              {/* A kudos has no work status (PIP-394). */}
              {!isKudos(idea) && <StatusBadge status={idea.status} />}
            </div>
          </div>
          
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
