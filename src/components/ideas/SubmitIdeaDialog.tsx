import { useState, useRef } from 'react';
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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCreateIdea } from '@/hooks/useIdeas';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { Upload, X, Image as ImageIcon, Bug, Lightbulb } from 'lucide-react';

interface SubmitIdeaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SubmitIdeaDialog({ open, onOpenChange }: SubmitIdeaDialogProps) {
  const { user } = useAuth();
  const [type, setType] = useState<'bug' | 'idea'>('idea');
  
  // Bug fields
  const [bugTitle, setBugTitle] = useState('');
  const [bugDescription, setBugDescription] = useState('');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  
  // Idea fields
  const [ideaTitle, setIdeaTitle] = useState('');
  const [problemStatement, setProblemStatement] = useState('');
  const [desiredOutcome, setDesiredOutcome] = useState('');
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const createIdea = useCreateIdea();

  const resetForm = () => {
    setBugTitle('');
    setBugDescription('');
    setScreenshot(null);
    setScreenshotPreview(null);
    setIdeaTitle('');
    setProblemStatement('');
    setDesiredOutcome('');
  };

  const handleFileSelect = (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be under 5MB');
      return;
    }
    setScreenshot(file);
    const reader = new FileReader();
    reader.onload = (e) => setScreenshotPreview(e.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelect(file);
  };

  const removeScreenshot = () => {
    setScreenshot(null);
    setScreenshotPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const uploadScreenshot = async (): Promise<string | null> => {
    if (!screenshot || !user) return null;
    
    setUploading(true);
    try {
      const fileExt = screenshot.name.split('.').pop();
      const fileName = `${user.id}/${Date.now()}.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage
        .from('feedback-attachments')
        .upload(fileName, screenshot);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('feedback-attachments')
        .getPublicUrl(fileName);

      return publicUrl;
    } catch (error) {
      console.error('Upload error:', error);
      toast.error('Failed to upload screenshot');
      return null;
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (type === 'bug') {
      if (!bugTitle.trim()) {
        toast.error('Please enter a title');
        return;
      }

      let screenshotUrl: string | null = null;
      if (screenshot) {
        screenshotUrl = await uploadScreenshot();
      }

      try {
        await createIdea.mutateAsync({
          type: 'bug',
          title: bugTitle.trim(),
          description: bugDescription.trim() || undefined,
          screenshot_url: screenshotUrl || undefined,
        });
        toast.success('Bug report submitted successfully');
        resetForm();
        onOpenChange(false);
      } catch (error) {
        toast.error('Failed to submit bug report');
      }
    } else {
      if (!ideaTitle.trim()) {
        toast.error('Please enter a title');
        return;
      }
      if (!problemStatement.trim()) {
        toast.error('Please describe the problem you\'re trying to solve');
        return;
      }

      try {
        await createIdea.mutateAsync({
          type: 'idea',
          title: ideaTitle.trim(),
          problem_statement: problemStatement.trim(),
          desired_outcome: desiredOutcome.trim() || undefined,
        });
        toast.success('Feature idea submitted successfully');
        resetForm();
        onOpenChange(false);
      } catch (error) {
        toast.error('Failed to submit feature idea');
      }
    }
  };

  const isSubmitting = createIdea.isPending || uploading;

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
      if (!isOpen) resetForm();
      onOpenChange(isOpen);
    }}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Submit Feedback</DialogTitle>
        </DialogHeader>

        <Tabs value={type} onValueChange={(v) => setType(v as 'bug' | 'idea')} className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="bug" className="flex items-center gap-2">
              <Bug className="h-4 w-4" />
              Bug Report
            </TabsTrigger>
            <TabsTrigger value="idea" className="flex items-center gap-2">
              <Lightbulb className="h-4 w-4" />
              Feature Idea
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          {type === 'bug' ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="bug-title">Title *</Label>
                <Input
                  id="bug-title"
                  placeholder="Brief summary of the bug"
                  value={bugTitle}
                  onChange={(e) => setBugTitle(e.target.value)}
                  maxLength={200}
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="bug-description">Description</Label>
                <Textarea
                  id="bug-description"
                  placeholder="Describe what happened and how to reproduce it..."
                  value={bugDescription}
                  onChange={(e) => setBugDescription(e.target.value)}
                  rows={3}
                  maxLength={2000}
                />
              </div>

              <div className="space-y-2">
                <Label>Screenshot (optional)</Label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                
                {screenshotPreview ? (
                  <div className="relative rounded-lg border overflow-hidden">
                    <img
                      src={screenshotPreview}
                      alt="Screenshot preview"
                      className="w-full max-h-48 object-contain bg-muted"
                    />
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      className="absolute top-2 right-2 h-7 w-7"
                      onClick={removeScreenshot}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div
                    className="border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:bg-muted/50 transition-colors"
                    onClick={() => fileInputRef.current?.click()}
                    onDrop={handleDrop}
                    onDragOver={(e) => e.preventDefault()}
                  >
                    <div className="flex flex-col items-center gap-2 text-muted-foreground">
                      <div className="p-2 rounded-full bg-muted">
                        <ImageIcon className="h-5 w-5" />
                      </div>
                      <div className="text-sm">
                        <span className="font-medium text-primary">Click to upload</span> or drag and drop
                      </div>
                      <p className="text-xs">PNG, JPG up to 5MB</p>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="idea-title">Title *</Label>
                <Input
                  id="idea-title"
                  placeholder="What's your idea?"
                  value={ideaTitle}
                  onChange={(e) => setIdeaTitle(e.target.value)}
                  maxLength={200}
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="problem-statement">What problem are you trying to solve? *</Label>
                <Textarea
                  id="problem-statement"
                  placeholder="Describe the problem or pain point this would address..."
                  value={problemStatement}
                  onChange={(e) => setProblemStatement(e.target.value)}
                  rows={3}
                  maxLength={2000}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="desired-outcome">What does success look like?</Label>
                <Textarea
                  id="desired-outcome"
                  placeholder="Describe the ideal outcome or result you're hoping for..."
                  value={desiredOutcome}
                  onChange={(e) => setDesiredOutcome(e.target.value)}
                  rows={3}
                  maxLength={2000}
                />
              </div>
            </>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Submitting...' : 'Submit'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
