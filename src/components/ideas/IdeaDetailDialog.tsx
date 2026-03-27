import { useState } from 'react';
import { Trash2, Pencil, X, Check } from 'lucide-react';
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

const SCREENSHOTS_MARKER = '**Screenshots:**';

function parseBugDescription(raw: string): { text: string; screenshotUrls: string[] } {
  const idx = raw.indexOf(SCREENSHOTS_MARKER);
  if (idx === -1) return { text: raw, screenshotUrls: [] };

  const text = raw.slice(0, idx).trim();
  const screenshotUrls = raw
    .slice(idx + SCREENSHOTS_MARKER.length)
    .split('\n')
    .map((l) => l.replace(/^\d+\.\s*/, '').trim())
    .filter((u) => /^https?:\/\//.test(u));

  return { text, screenshotUrls };
}

export function IdeaDetailDialog({ idea, open, onOpenChange }: IdeaDetailDialogProps) {
  const { user } = useAuth();
  const updateIdea = useUpdateIdea();
  const deleteIdea = useDeleteIdea();

  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const isAdmin = user?.roles?.includes('admin');
  const isOwner = user?.id === idea?.user_id;
  const canEdit = isAdmin;
  const canDelete = isAdmin || isOwner;

  if (!idea) return null;

  const { text: descriptionText, screenshotUrls } = idea.description
    ? parseBugDescription(idea.description)
    : { text: '', screenshotUrls: [] };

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
      toast.success('Idea updated');
      setIsEditing(false);
    } catch (error) {
      toast.error('Failed to update idea');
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
      toast.success('Idea deleted');
      onOpenChange(false);
    } catch (error) {
      toast.error('Failed to delete idea');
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

                    {descriptionText && (
                      <p className="text-sm text-muted-foreground mt-2 whitespace-pre-line">
                        {descriptionText}
                      </p>
                    )}

                    {screenshotUrls.length > 0 && (
                      <div className="mt-3">
                        <p className="text-xs font-medium text-muted-foreground mb-2">
                          Screenshots ({screenshotUrls.length})
                        </p>
                        <div
                          className={`grid gap-2 ${
                            screenshotUrls.length === 1
                              ? 'grid-cols-1'
                              : screenshotUrls.length <= 4
                              ? 'grid-cols-2'
                              : 'grid-cols-3'
                          }`}
                        >
                          {screenshotUrls.map((url, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setLightboxUrl(url)}
                              className="overflow-hidden rounded-md border hover:ring-2 hover:ring-ring transition-all focus:outline-none focus:ring-2 focus:ring-ring"
                            >
                              <img
                                src={url}
                                alt={`Screenshot ${i + 1}`}
                                className="w-full h-28 object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </DialogHeader>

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

      {lightboxUrl && (
        <Dialog open onOpenChange={() => setLightboxUrl(null)}>
          <DialogContent className="max-w-5xl p-0 overflow-hidden">
            <img
              src={lightboxUrl}
              alt="Screenshot fullsize"
              className="w-full h-auto max-h-[90vh] object-contain"
            />
          </DialogContent>
        </Dialog>
      )}

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Idea</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this idea? This action cannot be undone.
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
