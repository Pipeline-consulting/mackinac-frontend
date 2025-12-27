import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { VoteButtons } from './VoteButtons';
import { formatDistanceToNow } from 'date-fns';
import { MessageSquare } from 'lucide-react';
import type { Idea } from '@/hooks/useIdeas';

interface IdeasBoardProps {
  ideas: Idea[];
  onIdeaClick: (idea: Idea) => void;
}

const BOARD_STATUSES = [
  { key: 'under_review' as const, label: 'Under Review', color: 'bg-yellow-500' },
  { key: 'planned' as const, label: 'Planned', color: 'bg-blue-500' },
  { key: 'in_progress' as const, label: 'In Progress', color: 'bg-purple-500' },
  { key: 'completed' as const, label: 'Completed', color: 'bg-green-500' },
];

function BoardCard({ idea, onClick }: { idea: Idea; onClick: () => void }) {
  return (
    <Card
      className="p-3 cursor-pointer hover:bg-muted/50 transition-colors"
      onClick={onClick}
    >
      <h4 className="font-medium text-sm line-clamp-2 mb-2">{idea.title}</h4>
      
      {idea.description && (
        <p className="text-xs text-muted-foreground line-clamp-2 mb-3">
          {idea.description}
        </p>
      )}

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <VoteButtons
            ideaId={idea.id}
            voteCount={idea.vote_count}
            userVote={idea.user_vote}
            compact
          />
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <MessageSquare className="h-3 w-3" />
            <span>{idea.comment_count}</span>
          </div>
        </div>
        
        <div className="flex items-center gap-1.5">
          <img
            src={idea.author_avatar || '/default-avatar.jpg'}
            alt=""
            className="h-5 w-5 rounded-full object-cover"
          />
        </div>
      </div>

      <p className="text-[10px] text-muted-foreground mt-2">
        {formatDistanceToNow(new Date(idea.created_at), { addSuffix: true })}
      </p>
    </Card>
  );
}

function BoardColumn({
  status,
  label,
  color,
  ideas,
  onIdeaClick,
}: {
  status: string;
  label: string;
  color: string;
  ideas: Idea[];
  onIdeaClick: (idea: Idea) => void;
}) {
  return (
    <div className="flex-shrink-0 w-[280px] flex flex-col bg-muted/30 rounded-lg">
      <div className="p-3 border-b border-border">
        <div className="flex items-center gap-2">
          <div className={`h-2.5 w-2.5 rounded-full ${color}`} />
          <h3 className="font-medium text-sm">{label}</h3>
          <span className="ml-auto text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
            {ideas.length}
          </span>
        </div>
      </div>
      
      <ScrollArea className="flex-1 p-2">
        <div className="space-y-2">
          {ideas.map((idea) => (
            <BoardCard
              key={idea.id}
              idea={idea}
              onClick={() => onIdeaClick(idea)}
            />
          ))}
          {ideas.length === 0 && (
            <p className="text-xs text-muted-foreground text-center py-4">
              No ideas
            </p>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

export function IdeasBoard({ ideas, onIdeaClick }: IdeasBoardProps) {
  const ideasByStatus = BOARD_STATUSES.reduce((acc, { key }) => {
    acc[key] = ideas.filter((idea) => idea.status === key);
    return acc;
  }, {} as Record<string, Idea[]>);

  return (
    <div className="flex gap-4 overflow-x-auto pb-4 h-[calc(100vh-220px)]">
      {BOARD_STATUSES.map(({ key, label, color }) => (
        <BoardColumn
          key={key}
          status={key}
          label={label}
          color={color}
          ideas={ideasByStatus[key] || []}
          onIdeaClick={onIdeaClick}
        />
      ))}
    </div>
  );
}
