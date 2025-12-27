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

export function SubmitIdeaDialog({ open, onOpenChange }: SubmitIdeaDialogProps) {
  const { user } = useAuth();
  const [type, setType] = useState<SubmitType>('idea');
  const [title, setTitle] = useState('');
  
  // Idea fields
  const [problemStatement, setProblemStatement] = useState('');
  const [desiredOutcome, setDesiredOutcome] = useState('');
  
  // Bug fields
  const [pageName, setPageName] = useState('');
  const [bugDescription, setBugDescription] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  
  const createIdea = useCreateIdea();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        toast.error('Please upload an image file');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error('Image must be less than 5MB');
        return;
      }
      setScreenshotFile(file);
      const reader = new FileReader();
      reader.onload = () => setScreenshotPreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const removeScreenshot = () => {
    setScreenshotFile(null);
    setScreenshotPreview(null);
  };

  const resetForm = () => {
    setTitle('');
    setProblemStatement('');
    setDesiredOutcome('');
    setPageName('');
    setBugDescription('');
    setScreenshotFile(null);
    setScreenshotPreview(null);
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
      
      // Upload screenshot if provided
      let screenshotUrl: string | null = null;
      if (screenshotFile && user) {
        const fileExt = screenshotFile.name.split('.').pop();
        const fileName = `${user.id}/${Date.now()}.${fileExt}`;
        
        const { error: uploadError } = await supabase.storage
          .from('feedback-attachments')
          .upload(fileName, screenshotFile);
        
        if (uploadError) {
          console.error('Upload error:', uploadError);
          toast.error('Failed to upload screenshot');
          return;
        }
        
        const { data: publicUrlData } = supabase.storage
          .from('feedback-attachments')
          .getPublicUrl(fileName);
        
        screenshotUrl = publicUrlData.publicUrl;
      }
      
      // For bugs, combine page name and description into description field
      // For ideas, use problem statement as description
      const description = type === 'bug' 
        ? `**Page:** ${pageName || 'Not specified'}\n\n${bugDescription}`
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
                <Label>Screenshot (optional)</Label>
                {screenshotPreview ? (
                  <div className="relative">
                    <img 
                      src={screenshotPreview} 
                      alt="Screenshot preview" 
                      className="w-full h-40 object-cover rounded-md border"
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
                  <label className="flex flex-col items-center justify-center h-32 border-2 border-dashed rounded-md cursor-pointer hover:border-primary/50 transition-colors">
                    <Upload className="h-8 w-8 text-muted-foreground mb-2" />
                    <span className="text-sm text-muted-foreground">Click to upload a screenshot</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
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
