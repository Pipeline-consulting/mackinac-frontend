import { useState } from 'react';
import { Trash2, Pencil, X, Check, Bug, Lightbulb, ExternalLink } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { VoteButtons } from './VoteButtons';
import { StatusBadge } from './StatusBadge';
import { StatusSelector } from './StatusSelector';
import { CommentsSection } from './CommentsSection';
import { useUpdateIdea, useDeleteIdea, type Idea } from '@/hooks/useIdeas';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface IdeaDetailDialogProps {
  idea: Idea | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function IdeaDetailDialog({ idea, open, onOpenChange }: IdeaDetailDialogProps) {
  const { user } = useAuth();
  const updateIdea = useUpdateIdea();
  const deleteIdea = useDeleteIdea();
  
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const isAdmin = user?.roles?.includes('admin');
  const isOwner = user?.id === idea?.user_id;
  const canEdit = isAdmin;
  const canDelete = isAdmin || isOwner;

  if (!idea) return null;

  const TypeIcon = idea.type === 'bug' ? Bug : Lightbulb;
  const typeLabel = idea.type === 'bug' ? 'Bug Report' : 'Feature Idea';

  const handleStartEdit = () => {
    setEditTitle(idea.title);
    setEditDescription(idea.description || '');
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditTitle('');
    setEditDescription('');
  };

  const handleSaveEdit = async () => {
    try {
      await updateIdea.mutateAsync({
        id: idea.id,
        title: editTitle.trim(),
        description: editDescription.trim(),
      });
      toast.success('Feedback updated');
      setIsEditing(false);
    } catch (error) {
      toast.error('Failed to update feedback');
    }
  };

  const handleStatusChange = async (status: Idea['status']) => {
    try {
      await updateIdea.mutateAsync({ id: idea.id, status });
      toast.success('Status updated');
    } catch (error) {
      toast.error('Failed to update status');
    }
  };

  const handleDelete = async () => {
    try {
      await deleteIdea.mutateAsync(idea.id);
      toast.success('Feedback deleted');
      onOpenChange(false);
    } catch (error) {
      toast.error('Failed to delete feedback');
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[600px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-start gap-4">
              <VoteButtons
                ideaId={idea.id}
                voteCount={idea.vote_count}
                userVote={idea.user_vote}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant={idea.type === 'bug' ? 'destructive' : 'secondary'}>
                    <TypeIcon className="h-3 w-3 mr-1" />
                    {typeLabel}
                  </Badge>
                </div>
                
                {isEditing ? (
                  <div className="space-y-3">
                    <Input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="font-semibold"
                    />
                    <Textarea
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      rows={3}
                      placeholder="Description (optional)"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={handleSaveEdit} disabled={updateIdea.isPending}>
                        <Check className="h-4 w-4 mr-1" />
                        Save
                      </Button>
                      <Button size="sm" variant="ghost" onClick={handleCancelEdit}>
                        <X className="h-4 w-4 mr-1" />
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <DialogTitle className="pr-8">{idea.title}</DialogTitle>
                    {idea.description && (
                      <p className="text-sm text-muted-foreground mt-2">
                        {idea.description}
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          </DialogHeader>

          {/* Type-specific content */}
          {!isEditing && (
            <div className="space-y-4 py-2">
              {idea.type === 'bug' && idea.screenshot_url && (
                <div className="space-y-2">
                  <h4 className="text-sm font-medium">Screenshot</h4>
                  <a
                    href={idea.screenshot_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block relative group"
                  >
                    <img
                      src={idea.screenshot_url}
                      alt="Bug screenshot"
                      className="w-full rounded-lg border max-h-64 object-contain bg-muted"
                    />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center">
                      <span className="text-white text-sm flex items-center gap-1">
                        <ExternalLink className="h-4 w-4" />
                        View full size
                      </span>
                    </div>
                  </a>
                </div>
              )}

              {idea.type === 'idea' && (
                <>
                  {idea.problem_statement && (
                    <div className="space-y-1">
                      <h4 className="text-sm font-medium">Problem to Solve</h4>
                      <p className="text-sm text-muted-foreground bg-muted/50 p-3 rounded-lg">
                        {idea.problem_statement}
                      </p>
                    </div>
                  )}
                  {idea.desired_outcome && (
                    <div className="space-y-1">
                      <h4 className="text-sm font-medium">Desired Outcome</h4>
                      <p className="text-sm text-muted-foreground bg-muted/50 p-3 rounded-lg">
                        {idea.desired_outcome}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <div className="flex items-center justify-between py-3">
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <img
                  src={idea.author_avatar || '/default-avatar.jpg'}
                  alt=""
                  className="h-6 w-6 rounded-full object-cover"
                />
                <span>{idea.author_name || 'Anonymous'}</span>
              </div>
              <span>•</span>
              <span>
                {formatDistanceToNow(new Date(idea.created_at), { addSuffix: true })}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {isAdmin ? (
                <StatusSelector
                  status={idea.status}
                  onStatusChange={handleStatusChange}
                  disabled={updateIdea.isPending}
                />
              ) : (
                <StatusBadge status={idea.status} />
              )}

              {canEdit && !isEditing && (
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleStartEdit}>
                  <Pencil className="h-4 w-4" />
                </Button>
              )}

              {canDelete && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive hover:text-destructive"
                  onClick={() => setShowDeleteConfirm(true)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>

          <Separator />

          <CommentsSection ideaId={idea.id} />
        </DialogContent>
      </Dialog>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Feedback</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this feedback? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
