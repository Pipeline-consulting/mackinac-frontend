import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Video, Square, ChevronDown, Loader2, ImagePlus } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCreateIdea } from '@/hooks/useIdeas';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { supabaseFunctionUrl } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { IDEA_TYPE_CONFIG, KUDOS_AREAS, type IdeaType, type KudosArea } from '@/constants/ideaType';
import { IDEA_TYPE_ICONS } from './ideaTypeIcons';
import { cn } from '@/lib/utils';

interface SubmitIdeaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** "kudos" shares what went well (PIP-394); "feedback" is an idea or a bug. */
  kind?: 'feedback' | 'kudos';
  /** True while a screen recording is in progress, so the page can disable its other buttons. */
  onRecordingChange?: (recording: boolean) => void;
}

type SubmitType = Exclude<IdeaType, 'kudos'>;

/** The types the feedback dropdown offers; a kudos has its own button. */
const SUBMIT_TYPES: SubmitType[] = ['idea', 'bug'];

const MAX_PHOTOS = 6;
const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_PHOTO_SIZE_BYTES = 20 * 1024 * 1024;

function formatTime(secs: number) {
  const m = Math.floor(secs / 60).toString().padStart(2, '0');
  const s = (secs % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export function SubmitIdeaDialog({ open, onOpenChange, kind = 'feedback', onRecordingChange }: SubmitIdeaDialogProps) {
  const { user } = useAuth();
  const isKudos = kind === 'kudos';
  const [type, setType] = useState<SubmitType>('idea');
  const TypeIcon = IDEA_TYPE_ICONS[type];
  const [area, setArea] = useState<KudosArea | null>(null);
  const [description, setDescription] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [isRecordingMode, setIsRecordingMode] = useState(false);
  const [recordingBlob, setRecordingBlob] = useState<Blob | null>(null);
  const [recordingUrl, setRecordingUrl] = useState('');
  const [recordingTime, setRecordingTime] = useState(0);
  const [transcription, setTranscription] = useState('');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingTab, setRecordingTab] = useState<'recording' | 'transcription'>('recording');
  const [photos, setPhotos] = useState<File[]>([]);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const captureStreamsRef = useRef<MediaStream[]>([]);
  const savedStateRef = useRef<{ type: SubmitType; area: KudosArea | null; description: string } | null>(null);

  const createIdea = useCreateIdea();

  // Restore form state after recording ends
  useEffect(() => {
    if (!isRecordingMode && open && savedStateRef.current) {
      const s = savedStateRef.current;
      setType(s.type);
      setArea(s.area);
      setDescription(s.description);
      savedStateRef.current = null;
    }
  }, [isRecordingMode, open]);

  const transcribeRecording = async (blob: Blob) => {
    try {
      setIsTranscribing(true);
      const formData = new FormData();
      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      formData.append('audio', blob, `recording.${ext}`);
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch(
        supabaseFunctionUrl('groq-transcribe'),
        {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${session?.access_token || ''}` },
          body: formData,
        }
      );
      if (response.ok) {
        const { text } = await response.json();
        if (text) setTranscription(text);
      }
    } catch {
      // transcription is optional, don't block submission
    } finally {
      setIsTranscribing(false);
    }
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (recordingUrl) URL.revokeObjectURL(recordingUrl);
      audioContextRef.current?.close();
    };
  }, [recordingUrl]);

  useEffect(() => {
    onRecordingChange?.(isRecording);
    return () => onRecordingChange?.(false);
  }, [isRecording, onRecordingChange]);

  // Leaving mid-recording stops the capture, so the browser stops sharing the
  // screen and the mic instead of recording with no Stop button on screen.
  useEffect(() => {
    return () => {
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.onstop = null;
        recorder.stop();
      }
      captureStreamsRef.current.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    };
  }, []);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });

      savedStateRef.current = { type, area, description };

      let micStream: MediaStream | null = null;
      try { micStream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { /* mic denied */ }
      captureStreamsRef.current = micStream ? [stream, micStream] : [stream];

      const audioCtx = new AudioContext();
      audioContextRef.current = audioCtx;
      const destination = audioCtx.createMediaStreamDestination();

      const screenAudioTracks = stream.getAudioTracks();
      if (screenAudioTracks.length > 0)
        audioCtx.createMediaStreamSource(new MediaStream(screenAudioTracks)).connect(destination);
      if (micStream)
        audioCtx.createMediaStreamSource(micStream).connect(destination);

      const combinedStream = new MediaStream([
        ...stream.getVideoTracks(),
        ...destination.stream.getAudioTracks(),
      ]);

      const mimeType = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4;codecs=h264,aac',
        'video/mp4',
      ].find((t) => MediaRecorder.isTypeSupported(t)) ?? '';

      chunksRef.current = [];
      const mr = new MediaRecorder(combinedStream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };

      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mr.mimeType });
        stream.getTracks().forEach((t) => t.stop());
        micStream?.getTracks().forEach((t) => t.stop());
        audioCtx.close();
        audioContextRef.current = null;
        setRecordingBlob(blob);
        setRecordingUrl(URL.createObjectURL(blob));
        setIsRecording(false);
        setIsRecordingMode(false);
        if (timerRef.current) clearInterval(timerRef.current);
        transcribeRecording(blob);
      };

      mr.start(1000);
      setIsRecordingMode(true);
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(() => setRecordingTime((p) => p + 1), 1000);
    } catch {
      // user cancelled screen picker
    }
  };

  const removeRecording = () => {
    if (recordingUrl) URL.revokeObjectURL(recordingUrl);
    setRecordingBlob(null);
    setRecordingUrl('');
    setRecordingTime(0);
    setTranscription('');
    setRecordingTab('recording');
  };

  const handlePhotosSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;

    const availableSlots = MAX_PHOTOS - photos.length;
    if (availableSlots <= 0) {
      toast.error(`You can upload up to ${MAX_PHOTOS} photos`);
      return;
    }

    const candidates = files.slice(0, availableSlots);
    if (files.length > availableSlots) {
      toast.error(`Only ${availableSlots} additional photo(s) allowed`);
    }

    let runningTotal = photos.reduce((sum, p) => sum + p.size, 0);
    const accepted: File[] = [];

    for (const file of candidates) {
      if (!file.type.startsWith('image/')) {
        toast.error(`"${file.name}" is not an image file`);
        continue;
      }
      if (file.size > MAX_PHOTO_SIZE_BYTES) {
        toast.error(`"${file.name}" must be under 5MB`);
        continue;
      }
      if (runningTotal + file.size > MAX_TOTAL_PHOTO_SIZE_BYTES) {
        toast.error('Total photo size cannot exceed 20MB');
        break;
      }
      accepted.push(file);
      runningTotal += file.size;
    }

    if (!accepted.length) return;

    const newUrls = accepted.map((f) => URL.createObjectURL(f));
    setPhotos((p) => [...p, ...accepted]);
    setPhotoUrls((u) => [...u, ...newUrls]);
  };

  const removePhoto = (index: number) => {
    URL.revokeObjectURL(photoUrls[index]);
    setPhotos((p) => p.filter((_, i) => i !== index));
    setPhotoUrls((u) => u.filter((_, i) => i !== index));
  };

  const uploadPhotos = async (): Promise<string[]> => {
    if (!user || !photos.length) return [];
    return Promise.all(
      photos.map(async (photo) => {
        const ext = photo.name.split('.').pop() ?? 'jpg';
        const fileName = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error } = await supabase.storage
          .from('feedback-attachments')
          .upload(fileName, photo, { contentType: photo.type });
        if (error) throw error;
        return supabase.storage.from('feedback-attachments').getPublicUrl(fileName).data.publicUrl;
      })
    );
  };

  const resetForm = () => {
    setDescription('');
    setType('idea');
    setArea(null);
    removeRecording();
    photoUrls.forEach((u) => URL.revokeObjectURL(u));
    setPhotos([]);
    setPhotoUrls([]);
  };

  const uploadRecording = async (): Promise<string | null> => {
    if (!user || !recordingBlob) return null;
    const ext = recordingBlob.type.includes('mp4') ? 'mp4' : 'webm';
    const fileName = `${user.id}/${Date.now()}-recording.${ext}`;
    const { error } = await supabase.storage
      .from('feedback-attachments')
      .upload(fileName, recordingBlob, { contentType: recordingBlob.type });
    if (error) return null;
    return supabase.storage.from('feedback-attachments').getPublicUrl(fileName).data.publicUrl;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) { toast.error('Please add a description'); return; }

    try {
      setIsUploading(true);
      const [recordingUploadUrl, uploadedPhotoUrls] = await Promise.all([uploadRecording(), uploadPhotos()]);
      const fullDescription = description.trim() +
        (recordingUploadUrl ? `\n\n**Screen Recording:** ${recordingUploadUrl}` : '') +
        (transcription ? `\n\n**Transcription:**\n${transcription}` : '') +
        (uploadedPhotoUrls.length ? `\n\n**Screenshots:**\n${uploadedPhotoUrls.join('\n')}` : '');

      await createIdea.mutateAsync({
        title: description.trim().slice(0, 100),
        description: fullDescription,
        type: isKudos ? 'kudos' : type,
        area: isKudos ? area : null,
        problemStatement: null,
        desiredOutcome: null,
        screenshotUrl: null,
      });

      toast.success(isKudos ? 'Thanks for the kudos!' : 'Feedback submitted');
      resetForm();
      onOpenChange(false);
    } catch {
      toast.error(isKudos ? 'Failed to send kudos' : 'Failed to submit feedback');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <>
      <Dialog open={open && !isRecordingMode} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>{isKudos ? 'Share Kudos' : 'Submit Feedback'}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="description">{isKudos ? 'What went well?' : 'Description'}</Label>
                {!isKudos && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-7 gap-1.5 px-2 text-xs">
                      <TypeIcon className="h-3.5 w-3.5" />
                      {IDEA_TYPE_CONFIG[type].label}
                      <ChevronDown className="h-3 w-3" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {SUBMIT_TYPES.map((value) => {
                      const Icon = IDEA_TYPE_ICONS[value];
                      return (
                        <DropdownMenuItem key={value} onClick={() => setType(value)}>
                          <Icon className="h-4 w-4 mr-2" /> {IDEA_TYPE_CONFIG[value].label}
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
                )}
              </div>
              <Textarea
                id="description"
                placeholder={
                  isKudos
                    ? 'Tell us what worked well, like an answer that saved you time...'
                    : 'Describe your idea or bug...'
                }
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                maxLength={2000}
              />
            </div>

            {isKudos && (
              <div className="space-y-2">
                <Label>
                  Part of the app <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Part of the app">
                  {KUDOS_AREAS.map((option) => {
                    const selected = area === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setArea(selected ? null : option.value)}
                        className={cn(
                          'rounded-full border px-2.5 py-1 text-xs transition-colors',
                          selected
                            ? 'border-green-500/40 bg-green-500/10 text-green-700 dark:text-green-400'
                            : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground'
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Attachments */}
            {recordingUrl ? (
              <div className="space-y-2">
                <div className="flex items-center gap-4 border-b">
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

                {recordingTab === 'recording' ? (
                  <video src={recordingUrl} controls className="w-full rounded-md border bg-black max-h-40 object-contain" />
                ) : (
                  <div className="min-h-[80px] rounded-md border bg-muted/30 p-3">
                    {isTranscribing ? (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Transcribing audio...
                      </div>
                    ) : transcription ? (
                      <p className="text-xs text-foreground whitespace-pre-wrap">{transcription}</p>
                    ) : (
                      <p className="text-xs text-muted-foreground">No transcription available.</p>
                    )}
                  </div>
                )}

                <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-muted-foreground" onClick={removeRecording}>
                  <X className="h-3.5 w-3.5 mr-1" /> Remove recording
                </Button>
              </div>
            ) : photoUrls.length > 0 ? (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {photoUrls.map((url, i) => (
                    <div key={i} className="relative group">
                      <img src={url} alt="" className="h-16 w-16 rounded-md border object-cover" />
                      <button
                        type="button"
                        onClick={() => removePhoto(i)}
                        className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="h-16 w-16 rounded-md border border-dashed flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-foreground transition-colors"
                  >
                    <ImagePlus className="h-5 w-5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="flex-1" onClick={startRecording}>
                  <Video className="h-4 w-4 mr-2" /> Record Screen
                </Button>
                <Button type="button" variant="outline" className="flex-1" onClick={() => photoInputRef.current?.click()}>
                  <ImagePlus className="h-4 w-4 mr-2" /> Upload Photos
                </Button>
              </div>
            )}

            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handlePhotosSelected}
            />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" disabled={createIdea.isPending || isUploading}>
                {createIdea.isPending || isUploading ? 'Submitting...' : 'Submit'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {isRecording && createPortal(
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[200] flex items-center gap-3 px-5 py-3 rounded-full bg-zinc-900 shadow-2xl border border-zinc-700">
          <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse" />
          <span className="text-sm font-medium text-white">Recording</span>
          <span className="text-sm tabular-nums text-zinc-400 min-w-[38px]">{formatTime(recordingTime)}</span>
          <div className="w-px h-4 bg-zinc-700" />
          <Button type="button" size="sm" variant="destructive" className="h-7 rounded-full px-3 text-xs" onClick={() => mediaRecorderRef.current?.stop()}>
            <Square className="h-3 w-3 mr-1.5 fill-current" /> Stop
          </Button>
        </div>,
        document.body
      )}
    </>
  );
}
