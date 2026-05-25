import { useComments } from '@/hooks/useComments';
import { CommentItem } from './CommentItem';
import { CommentInput } from './CommentInput';
import { Skeleton } from '@/components/ui/skeleton';

interface CommentsSectionProps {
  ideaId: string;
}

export function CommentsSection({ ideaId }: CommentsSectionProps) {
  const { data: comments, isLoading } = useComments(ideaId);

  // Organize comments into threads (parent comments with replies)
  const parentComments = comments?.filter(c => !c.parent_id) || [];
  const repliesMap = new Map<string, typeof comments>();
  
  comments?.forEach(comment => {
    if (comment.parent_id) {
      const existing = repliesMap.get(comment.parent_id) || [];
      existing.push(comment);
      repliesMap.set(comment.parent_id, existing);
    }
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="font-medium text-sm">
        Comments ({comments?.length || 0})
      </h3>
      
      <CommentInput ideaId={ideaId} />

      <div className="space-y-4 mt-4">
        {parentComments.map(comment => (
          <div key={comment.id} className="space-y-2">
            <CommentItem comment={comment} ideaId={ideaId} />
            {repliesMap.get(comment.id)?.map(reply => (
              <CommentItem 
                key={reply.id} 
                comment={reply} 
                ideaId={ideaId} 
                isReply 
              />
            ))}
          </div>
        ))}
        
        {parentComments.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-4">
            No comments yet. Be the first to comment!
          </p>
        )}
      </div>
    </div>
  );
}
