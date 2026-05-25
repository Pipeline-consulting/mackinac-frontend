import { useState } from 'react';
import { Trash2, Reply, MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { CommentInput } from './CommentInput';
import { useDeleteComment } from '@/hooks/useComments';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import type { Comment } from '@/hooks/useComments';

interface CommentItemProps {
  comment: Comment;
  ideaId: string;
  isReply?: boolean;
}

export function CommentItem({ comment, ideaId, isReply }: CommentItemProps) {
  const [showReply, setShowReply] = useState(false);
  const deleteComment = useDeleteComment();
  const { user } = useAuth();

  const isOwner = user?.id === comment.user_id;
  const isAdmin = user?.roles?.includes('admin');
  const canDelete = isOwner || isAdmin;

  const handleDelete = async () => {
    try {
      await deleteComment.mutateAsync({ id: comment.id, ideaId });
      toast.success('Comment deleted');
    } catch (error) {
      toast.error('Failed to delete comment');
    }
  };

  return (
    <div className={`${isReply ? 'ml-8 pl-4 border-l border-border' : ''}`}>
      <div className="flex items-start gap-3">
        <img
          src={comment.author_avatar || '/default-avatar.jpg'}
          alt=""
          className="h-8 w-8 rounded-full object-cover flex-shrink-0"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{comment.author_name || 'Anonymous'}</span>
            <span className="text-xs text-muted-foreground">
              {formatDistanceToNow(new Date(comment.created_at), { addSuffix: true })}
            </span>
          </div>
          <p className="text-sm mt-1 whitespace-pre-wrap">{comment.content}</p>
          <div className="flex items-center gap-2 mt-2">
            {!isReply && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => setShowReply(!showReply)}
              >
                <Reply className="h-3 w-3 mr-1" />
                Reply
              </Button>
            )}
            {canDelete && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-7 w-7 p-0">
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem 
                    onClick={handleDelete}
                    className="text-destructive focus:text-destructive"
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
      </div>

      {showReply && (
        <div className="ml-11 mt-2">
          <CommentInput
            ideaId={ideaId}
            parentId={comment.id}
            onCancel={() => setShowReply(false)}
            placeholder="Write a reply..."
          />
        </div>
      )}
    </div>
  );
}
