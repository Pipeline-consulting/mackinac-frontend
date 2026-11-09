import { useState } from 'react';
import { Trash2, Pencil, X, Check, Download, Loader2 } from 'lucide-react';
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
import { TypeBadge } from './TypeBadge';
import { isKudos } from '@/utils/feedbackFilters';
import { IDEA_TYPE_CONFIG } from '@/constants/ideaType';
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
const RECORDING_MARKER = '**Screen Recording:**';
const TRANSCRIPTION_MARKER = '**Transcription:**';

function parseDescription(raw: string): { text: string; screenshotUrls: string[]; recordingUrl: string | null; transcription: string | null } {
  const recIdx = raw.indexOf(RECORDING_MARKER);
  const transIdx = raw.indexOf(TRANSCRIPTION_MARKER);
  const ssIdx = raw.indexOf(SCREENSHOTS_MARKER);

  const sortedPositions = [recIdx, transIdx, ssIdx].filter((i) => i !== -1).sort((a, b) => a - b);
  const sectionEnd = (start: number) => sortedPositions.find((p) => p > start) ?? raw.length;
  const sectionBody = (start: number, markerLen: number) => raw.slice(start + markerLen, sectionEnd(start)).trim();

  const text = (sortedPositions[0] !== undefined ? raw.slice(0, sortedPositions[0]) : raw).trim();
  const recordingUrl = recIdx === -1 ? null : (sectionBody(recIdx, RECORDING_MARKER.length).split(/\s/)[0] || null);
  const transcription = transIdx === -1 ? null : (sectionBody(transIdx, TRANSCRIPTION_MARKER.length) || null);
  const screenshotUrls = ssIdx === -1
    ? []
    : sectionBody(ssIdx, SCREENSHOTS_MARKER.length)
        .split('\n')
        .map((l) => l.replace(/^\d+\.\s*/, '').trim())
        .filter((u) => /^https?:\/\//.test(u));

  return { text, screenshotUrls, recordingUrl, transcription };
}

function getRecordingFilename(url: string, ideaId: string): string {
  try {
    const basename = new URL(url).pathname.split('/').pop();
    if (basename && /\.(webm|mp4)$/i.test(basename)) return basename;
  } catch {
    // fall through to default name
  }
  const ext = url.includes('.mp4') ? 'mp4' : 'webm';
  return `feedback-recording-${ideaId.slice(0, 8)}.${ext}`;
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
  const [recordingTab, setRecordingTab] = useState<'recording' | 'transcription'>('recording');
  const [isDownloadingRecording, setIsDownloadingRecording] = useState(false);

  const isAdmin = user?.roles?.includes('admin');
  const isOwner = user?.id === idea?.user_id;
  const canEdit = isAdmin;
  const canDelete = isAdmin || isOwner;

  if (!idea) return null;

  const kudos = isKudos(idea);
  const { label: typeLabel, noun } = IDEA_TYPE_CONFIG[idea.type];

  const { text: descriptionText, screenshotUrls, recordingUrl, transcription } = idea.description
    ? parseDescription(idea.description)
    : { text: '', screenshotUrls: [], recordingUrl: null, transcription: null };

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
      toast.success(`${typeLabel} updated`);
      setIsEditing(false);
    } catch (error) {
      toast.error(`Failed to update this ${noun}`);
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
      toast.success(`${typeLabel} deleted`);
      onOpenChange(false);
    } catch (error) {
      toast.error(`Failed to delete this ${noun}`);
    }
  };

  const handleDownloadRecording = async () => {
    if (!recordingUrl) return;

    setIsDownloadingRecording(true);
    try {
      const response = await fetch(recordingUrl);
      if (!response.ok) throw new Error('Download failed');

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = getRecordingFilename(recordingUrl, idea.id);
      link.click();
      URL.revokeObjectURL(objectUrl);
      toast.success('Recording downloaded');
    } catch {
      toast.error('Failed to download recording');
    } finally {
      setIsDownloadingRecording(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[760px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-start gap-4">
              {!kudos && (
                <VoteButtons
                  ideaId={idea.id}
                  voteCount={idea.vote_count}
                  userVote={idea.user_vote}
                />
              )}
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
                    <DialogTitle className="sr-only">{idea.title}</DialogTitle>

                    {descriptionText && (
                      <p className="text-sm whitespace-pre-line">
                        {descriptionText}
                      </p>
                    )}

                    {recordingUrl && (
                      <div className="mt-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 border-b">
                          <div className="flex items-center gap-4">
                            {(['recording', 'transcription'] as const).map((tab) => (
                              <button
                                key={tab}
                                type="button"
                                onClick={() => setRecordingTab(tab)}
                                className={`pb-1.5 text-xs font-medium capitalize transition-colors ${
                                  recordingTab === tab
                                    ? 'border-b-2 border-foreground text-foreground'
                                    : 'text-muted-foreground hover:text-foreground'
                                }`}
                              >
                                {tab.charAt(0).toUpperCase() + tab.slice(1)}
                              </button>
                            ))}
                          </div>
                          {recordingTab === 'recording' && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1.5 px-2 text-xs shrink-0"
                              onClick={() => void handleDownloadRecording()}
                              disabled={isDownloadingRecording}
                            >
                              {isDownloadingRecording ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Download className="h-3.5 w-3.5" />
                              )}
                              Download
                            </Button>
                          )}
                        </div>
                        {recordingTab === 'recording' ? (
                          <video src={recordingUrl} controls className="w-full rounded-md border bg-black" />
                        ) : (
                          <div className="min-h-[80px] rounded-md border bg-muted/30 p-3">
                            {transcription ? (
                              <p className="text-xs text-foreground whitespace-pre-wrap">{transcription}</p>
                            ) : (
                              <p className="text-xs text-muted-foreground">No transcription available.</p>
                            )}
                          </div>
                        )}
                      </div>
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
              <TypeBadge type={idea.type} area={idea.area} />
              {/* A kudos has no work status to set or show (PIP-394). */}
              {kudos ? null : isAdmin ? (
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
            <AlertDialogTitle>Delete {typeLabel}</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this {noun}? This action cannot be undone.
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
