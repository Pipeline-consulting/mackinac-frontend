import { useState, useEffect } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useProjects, Project } from "@/contexts/ProjectsContext";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { CoverImagePicker } from "./CoverImagePicker";

interface EditProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
}

export function EditProjectDialog({ open, onOpenChange, project }: EditProjectDialogProps) {
  const [title, setTitle] = useState(project.title);
  const [description, setDescription] = useState(project.description || "");
  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [coverImagePreview, setCoverImagePreview] = useState<string | null>(project.coverImageUrl);
  const [isCustomUpload, setIsCustomUpload] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [coverChanged, setCoverChanged] = useState(false);
  
  const { updateProject } = useProjects();
  const { user } = useAuth();

  // Reset form when project changes or dialog opens
  useEffect(() => {
    if (open) {
      setTitle(project.title);
      setDescription(project.description || "");
      setCoverImage(null);
      setCoverImagePreview(project.coverImageUrl);
      setIsCustomUpload(false);
      setCoverChanged(false);
    }
  }, [open, project]);

  const handleSelectDefault = (url: string) => {
    if (coverImagePreview && isCustomUpload) {
      URL.revokeObjectURL(coverImagePreview);
    }
    setCoverImage(null);
    setCoverImagePreview(url);
    setIsCustomUpload(false);
    setCoverChanged(true);
  };

  const handleSelectCustom = (file: File, previewUrl: string) => {
    if (coverImagePreview && isCustomUpload) {
      URL.revokeObjectURL(coverImagePreview);
    }
    setCoverImage(file);
    setCoverImagePreview(previewUrl);
    setIsCustomUpload(true);
    setCoverChanged(true);
  };

  const handleRemoveCover = () => {
    if (coverImagePreview && isCustomUpload) {
      URL.revokeObjectURL(coverImagePreview);
    }
    setCoverImage(null);
    setCoverImagePreview(null);
    setIsCustomUpload(false);
    setCoverChanged(true);
  };

  const uploadCoverImage = async (): Promise<string | null> => {
    if (!coverImage || !user) return null;

    setIsUploading(true);
    try {
      const fileExt = coverImage.name.split('.').pop();
      const fileName = `${user.id}/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('project-covers')
        .upload(fileName, coverImage);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('project-covers')
        .getPublicUrl(fileName);

      return publicUrl;
    } catch (error) {
      console.error('Error uploading cover image:', error);
      toast.error('Failed to upload cover image');
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setIsSubmitting(true);
    
    try {
      let coverImageUrl: string | null | undefined = undefined;
      
      if (coverChanged) {
        if (isCustomUpload && coverImage) {
          coverImageUrl = await uploadCoverImage();
        } else if (coverImagePreview) {
          // Using a default cover
          coverImageUrl = coverImagePreview;
        } else {
          // Cover was removed
          coverImageUrl = null;
        }
      }

      await updateProject(project.id, {
        title: title.trim(),
        description: description.trim(),
        ...(coverImageUrl !== undefined && { coverImageUrl }),
      });
      
      toast.success("Project updated");
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Edit Project</DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          {/* Cover Image */}
          <div className="space-y-2">
            <Label>Cover Image (Optional)</Label>
            <CoverImagePicker
              selectedPreview={coverImagePreview}
              onSelectDefault={handleSelectDefault}
              onSelectCustom={handleSelectCustom}
              onRemove={handleRemoveCover}
              isCustomUpload={isCustomUpload}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-title">Project Title</Label>
            <Input
              id="edit-title"
              placeholder="Enter project title..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="edit-description">Description (Optional)</Label>
            <Textarea
              id="edit-description"
              placeholder="Describe what this project is about..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>

          <Button 
            type="submit" 
            className="w-full"
            disabled={!title.trim() || isSubmitting || isUploading}
          >
            {(isSubmitting || isUploading) && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Save Changes
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
