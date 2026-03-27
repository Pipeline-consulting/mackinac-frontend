import { useState } from 'react';
import { Bug, Lightbulb, Upload, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useCreateIdea } from '@/hooks/useIdeas';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

interface SubmitIdeaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type SubmitType = 'idea' | 'bug';
type ScreenshotPreview = {
  file: File;
  dataUrl: string;
};

export function SubmitIdeaDialog({ open, onOpenChange }: SubmitIdeaDialogProps) {
  const MAX_SCREENSHOTS = 6;
  const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
  const MAX_TOTAL_SIZE_BYTES = 20 * 1024 * 1024;
  const { user } = useAuth();
  const [type, setType] = useState<SubmitType>('idea');
  const [title, setTitle] = useState('');
  
  // Idea fields
  const [problemStatement, setProblemStatement] = useState('');
  const [desiredOutcome, setDesiredOutcome] = useState('');
  
  // Bug fields
  const [pageName, setPageName] = useState('');
  const [bugDescription, setBugDescription] = useState('');
  const [screenshots, setScreenshots] = useState<ScreenshotPreview[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  
  const createIdea = useCreateIdea();

  const createPreview = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('Failed to read screenshot'));
      reader.readAsDataURL(file);
    });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (selectedFiles.length === 0) return;

    const availableSlots = MAX_SCREENSHOTS - screenshots.length;
    if (availableSlots <= 0) {
      toast.error(`You can upload up to ${MAX_SCREENSHOTS} screenshots`);
      return;
    }

    const candidateFiles = selectedFiles.slice(0, availableSlots);
    if (selectedFiles.length > availableSlots) {
      toast.error(`Only ${availableSlots} additional screenshot(s) allowed`);
    }

    let currentTotalSize = screenshots.reduce((sum, item) => sum + item.file.size, 0);
    const acceptedFiles: File[] = [];

    for (const file of candidateFiles) {
      if (!file.type.startsWith('image/')) {
        toast.error(`"${file.name}" is not an image file`);
        continue;
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        toast.error(`"${file.name}" must be under 5MB`);
        continue;
      }

      if (currentTotalSize + file.size > MAX_TOTAL_SIZE_BYTES) {
        toast.error('Total screenshot size cannot exceed 20MB');
        break;
      }

      acceptedFiles.push(file);
      currentTotalSize += file.size;
    }

    if (acceptedFiles.length === 0) return;

    try {
      const previews = await Promise.all(acceptedFiles.map((file) => createPreview(file)));
      const nextItems = acceptedFiles.map((file, index) => ({
        file,
        dataUrl: previews[index],
      }));
      setScreenshots((prev) => [...prev, ...nextItems]);
    } catch {
      toast.error('Could not generate screenshot previews');
    }

    e.target.value = '';
  };

  const removeScreenshot = (index: number) => {
    setScreenshots((prev) => prev.filter((_, itemIndex) => itemIndex !== index));
  };

  const resetForm = () => {
    setTitle('');
    setProblemStatement('');
    setDesiredOutcome('');
    setPageName('');
    setBugDescription('');
    setScreenshots([]);
  };

  const uploadScreenshots = async (): Promise<string[]> => {
    if (!user || screenshots.length === 0) return [];

    const uploadedUrls = await Promise.all(
      screenshots.map(async ({ file }) => {
        const fileExt = file.name.split('.').pop();
        const fileName = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${fileExt}`;
        const { error: uploadError } = await supabase.storage
          .from('feedback-attachments')
          .upload(fileName, file);

        if (uploadError) {
          throw uploadError;
        }

        const { data: publicUrlData } = supabase.storage
          .from('feedback-attachments')
          .getPublicUrl(fileName);

        return publicUrlData.publicUrl;
      })
    );

    return uploadedUrls;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!title.trim()) {
      toast.error('Please enter a title');
      return;
    }

    if (type === 'idea' && !problemStatement.trim()) {
      toast.error('Please describe the problem you want to solve');
      return;
    }

    if (type === 'bug' && !bugDescription.trim()) {
      toast.error('Please describe the bug');
      return;
    }

    try {
      setIsUploading(true);
      
      // Upload screenshots if provided
      const screenshotUrls = type === 'bug' ? await uploadScreenshots() : [];
      const screenshotUrl = screenshotUrls[0] || null;
      
      // For bugs, combine page name and description into description field
      // For ideas, use problem statement as description
      const description = type === 'bug' 
        ? [
            `**Page:** ${pageName || 'Not specified'}`,
            bugDescription,
            screenshotUrls.length > 0
              ? `**Screenshots:**\n${screenshotUrls.map((url, index) => `${index + 1}. ${url}`).join('\n')}`
              : '',
          ]
            .filter(Boolean)
            .join('\n\n')
        : problemStatement;

      await createIdea.mutateAsync({ 
        title: title.trim(), 
        description: description.trim(),
        type,
        problemStatement: type === 'idea' ? problemStatement.trim() : null,
        desiredOutcome: type === 'idea' ? desiredOutcome.trim() || null : null,
        screenshotUrl,
      });
      
      toast.success(type === 'bug' ? 'Bug reported successfully' : 'Idea submitted successfully');
      resetForm();
      onOpenChange(false);
    } catch (error) {
      toast.error(type === 'bug' ? 'Failed to report bug' : 'Failed to submit idea');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Submit Feedback</DialogTitle>
        </DialogHeader>
        
        {/* Type Toggle */}
        <div className="flex gap-2 p-1 bg-muted rounded-lg">
          <button
            type="button"
            onClick={() => setType('idea')}
            className={cn(
              "flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors",
              type === 'idea' 
                ? "bg-background text-foreground shadow-sm" 
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Lightbulb className="h-4 w-4" />
            Idea
          </button>
          <button
            type="button"
            onClick={() => setType('bug')}
            className={cn(
              "flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors",
              type === 'bug' 
                ? "bg-background text-foreground shadow-sm" 
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Bug className="h-4 w-4" />
            Bug
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">Title *</Label>
            <Input
              id="title"
              placeholder={type === 'bug' ? "Brief summary of the bug" : "What's your idea?"}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
            />
          </div>

          {type === 'idea' ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="problem">What problem are you trying to solve? *</Label>
                <Textarea
                  id="problem"
                  placeholder="Describe the problem or pain point you're experiencing..."
                  value={problemStatement}
                  onChange={(e) => setProblemStatement(e.target.value)}
                  rows={3}
                  maxLength={2000}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="outcome">What does the ideal outcome look like?</Label>
                <Textarea
                  id="outcome"
                  placeholder="Describe what success looks like or how you'd want this to work..."
                  value={desiredOutcome}
                  onChange={(e) => setDesiredOutcome(e.target.value)}
                  rows={3}
                  maxLength={2000}
                />
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="page">What page were you on?</Label>
                <Input
                  id="page"
                  placeholder="e.g., Dashboard, Settings, Login..."
                  value={pageName}
                  onChange={(e) => setPageName(e.target.value)}
                  maxLength={100}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bugDescription">Describe the bug *</Label>
                <Textarea
                  id="bugDescription"
                  placeholder="What happened? What did you expect to happen?"
                  value={bugDescription}
                  onChange={(e) => setBugDescription(e.target.value)}
                  rows={4}
                  maxLength={2000}
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Screenshots (optional)</Label>
                  <span className="text-xs text-muted-foreground">
                    {screenshots.length}/{MAX_SCREENSHOTS}
                  </span>
                </div>

                {screenshots.length < MAX_SCREENSHOTS && (
                  <label className="flex flex-col items-center justify-center h-28 border-2 border-dashed rounded-md cursor-pointer hover:border-primary/50 transition-colors">
                    <Upload className="h-7 w-7 text-muted-foreground mb-2" />
                    <span className="text-sm text-muted-foreground">Add screenshot(s)</span>
                    <span className="text-xs text-muted-foreground">Up to 6 images, 5MB each</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                )}

                {screenshots.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {screenshots.map((screenshot, index) => (
                      <div key={`${screenshot.file.name}-${index}`} className="relative">
                        <img
                          src={screenshot.dataUrl}
                          alt={`Screenshot preview ${index + 1}`}
                          className="h-24 w-full rounded-md border object-cover"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon"
                          className="absolute top-1 right-1 h-6 w-6"
                          onClick={() => removeScreenshot(index)}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createIdea.isPending || isUploading}>
              {createIdea.isPending || isUploading ? 'Submitting...' : 'Submit'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
