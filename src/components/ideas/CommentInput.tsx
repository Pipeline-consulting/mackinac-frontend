import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useCreateComment } from '@/hooks/useComments';
import { toast } from 'sonner';

interface CommentInputProps {
  ideaId: string;
  parentId?: string;
  onCancel?: () => void;
  placeholder?: string;
}

export function CommentInput({ ideaId, parentId, onCancel, placeholder = 'Add a comment...' }: CommentInputProps) {
  const [content, setContent] = useState('');
  const createComment = useCreateComment();

  const handleSubmit = async () => {
    if (!content.trim()) return;

    try {
      await createComment.mutateAsync({ 
        ideaId, 
        content: content.trim(), 
        parentId 
      });
      setContent('');
      onCancel?.();
    } catch (error) {
      toast.error('Failed to add comment');
    }
  };

  return (
    <div className="space-y-2">
      <Textarea
        placeholder={placeholder}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={2}
        className="resize-none"
      />
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button 
          size="sm" 
          onClick={handleSubmit}
          disabled={!content.trim() || createComment.isPending}
        >
          {createComment.isPending ? 'Posting...' : 'Post'}
        </Button>
      </div>
    </div>
  );
}
