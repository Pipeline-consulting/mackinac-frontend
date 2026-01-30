import { useState, useEffect } from "react";
import { X, Save, Highlighter, Trash2, ExternalLink, MessageSquare, FileText, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { TagInput } from "@/components/highlights/TagInput";
import { useSupabaseProjects } from "@/hooks/useProjects";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Highlight } from "@/contexts/HighlightsContext";

interface HighlightEditorPanelProps {
  highlight: Highlight | null;
  existingTags: string[];
  onSave: (updates: { note: string; color: Highlight['color']; tags: string[]; projectId: string | null }) => void;
  onDelete: () => void;
  onOpenSource: () => void;
  onClose: () => void;
  hideProjectSelector?: boolean;
}

const HIGHLIGHT_COLORS: { value: Highlight['color']; bg: string; border: string }[] = [
  { value: 'green', bg: 'bg-emerald-200', border: 'border-emerald-500' },
  { value: 'blue', bg: 'bg-blue-200', border: 'border-blue-500' },
  { value: 'red', bg: 'bg-red-200', border: 'border-red-500' },
  { value: 'purple', bg: 'bg-purple-200', border: 'border-purple-500' },
  { value: 'yellow', bg: 'bg-yellow-200', border: 'border-yellow-500' },
];

export function HighlightEditorPanel({ 
  highlight, 
  existingTags,
  onSave, 
  onDelete,
  onOpenSource,
  onClose,
  hideProjectSelector = false,
}: HighlightEditorPanelProps) {
  const { projects, createProject } = useSupabaseProjects();
  
  const [note, setNote] = useState("");
  const [color, setColor] = useState<Highlight['color']>('yellow');
  const [tags, setTags] = useState<string[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>("");
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [hasChanges, setHasChanges] = useState(false);

  // Reset form when highlight changes
  useEffect(() => {
    if (highlight) {
      setNote(highlight.note);
      setColor(highlight.color);
      setTags(highlight.tags);
      setSelectedProject(highlight.projectId || "");
    } else {
      setNote("");
      setColor('yellow');
      setTags([]);
      setSelectedProject("");
    }
    setHasChanges(false);
    setIsCreatingProject(false);
    setNewProjectName("");
  }, [highlight]);

  const handleNoteChange = (value: string) => {
    setNote(value);
    setHasChanges(true);
  };

  const handleColorChange = (newColor: Highlight['color']) => {
    setColor(newColor);
    setHasChanges(true);
  };

  const handleTagsChange = (newTags: string[]) => {
    setTags(newTags);
    setHasChanges(true);
  };

  const handleProjectChange = (value: string) => {
    if (value === "create-new") {
      setIsCreatingProject(true);
    } else {
      setSelectedProject(value);
      setHasChanges(true);
    }
  };

  const handleCreateProject = async () => {
    if (newProjectName.trim()) {
      const newProjectId = await createProject(newProjectName.trim());
      if (newProjectId) {
        setSelectedProject(newProjectId);
        setIsCreatingProject(false);
        setNewProjectName("");
        setHasChanges(true);
        toast.success("Project created");
      } else {
        toast.error("Failed to create project");
      }
    }
  };

  const handleCopyText = async () => {
    if (highlight) {
      try {
        await navigator.clipboard.writeText(highlight.text);
        toast.success("Copied to clipboard");
      } catch (error) {
        toast.error("Failed to copy text");
      }
    }
  };

  const handleSave = () => {
    onSave({ note, color, tags, projectId: selectedProject || null });
    setHasChanges(false);
  };

  if (!highlight) {
    return (
      <div className="flex flex-col h-full items-center justify-center text-muted-foreground">
        <Highlighter className="h-12 w-12 mb-4 opacity-50" />
        <p className="text-sm">Select a highlight to view details</p>
      </div>
    );
  }

  const isConversationHighlight = highlight.sourceType === 'conversation' || 
    highlight.documentId?.startsWith('conversation:') ||
    !!highlight.conversationId;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-border bg-muted/30">
        <div className="flex items-center gap-2">
          <Highlighter className="h-4 w-4 text-primary" />
          <span className="text-sm font-medium">Edit Highlight</span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="default"
            size="sm"
            onClick={handleSave}
            disabled={!hasChanges}
            className="h-7"
          >
            <Save className="h-3.5 w-3.5 mr-1.5" />
            Save
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col py-4 px-4 gap-5 overflow-auto">
        {/* Source Badge & Open Link */}
        <div className="flex items-center justify-between">
          {isConversationHighlight ? (
            <span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded-full flex items-center gap-1">
              <MessageSquare className="h-3 w-3" />
              From Chat
            </span>
          ) : (
            <span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded-full flex items-center gap-1">
              <FileText className="h-3 w-3" />
              From Document
            </span>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={onOpenSource}
            className="h-7 text-xs"
          >
            <ExternalLink className="h-3.5 w-3.5 mr-1" />
            Open Source
          </Button>
        </div>

        {/* Highlighted Text */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium">Highlighted Text</Label>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleCopyText}
              className="h-7 px-2"
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="p-3 bg-muted rounded-md border border-border text-sm max-h-32 overflow-y-auto italic">
            "{highlight.text}"
          </div>
        </div>

        {/* Color Section */}
        <div className="space-y-2">
          <Label className="text-sm font-medium">Color</Label>
          <div className="flex items-center gap-3">
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c.value}
                onClick={() => handleColorChange(c.value)}
                className={cn(
                  "w-8 h-8 rounded-full border-2 transition-all focus:outline-none",
                  c.bg,
                  color === c.value ? c.border : "border-transparent"
                )}
              />
            ))}
          </div>
        </div>

        {/* Note Section */}
        <div className="space-y-2">
          <Label htmlFor="highlight-note" className="text-sm font-medium">Note</Label>
          <Textarea
            id="highlight-note"
            placeholder="Add a note about this highlight..."
            value={note}
            onChange={(e) => handleNoteChange(e.target.value)}
            className="min-h-24 resize-none"
          />
        </div>

        {/* Tags Section */}
        <div className="space-y-2">
          <Label className="text-sm font-medium">Tags</Label>
          <TagInput
            tags={tags}
            onChange={handleTagsChange}
            existingTags={existingTags}
            placeholder="Add tags..."
          />
        </div>

        {/* Project Section - hidden when in project context */}
        {!hideProjectSelector && (
          <div className="space-y-2">
            <Label className="text-sm font-medium">Project</Label>
            {isCreatingProject ? (
              <div className="flex items-center gap-2">
                <Input
                  placeholder="Project name..."
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreateProject();
                    if (e.key === 'Escape') setIsCreatingProject(false);
                  }}
                  autoFocus
                />
                <Button size="sm" onClick={handleCreateProject}>
                  Add
                </Button>
                <Button 
                  size="sm" 
                  variant="ghost" 
                  onClick={() => setIsCreatingProject(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <Select value={selectedProject} onValueChange={handleProjectChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a project..." />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      {project.title}
                    </SelectItem>
                  ))}
                  <SelectItem value="create-new" className="text-shakespeare-600">
                    + Create new project
                  </SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between p-4 border-t border-border">
        <Button
          variant="ghost"
          size="sm"
          onClick={onDelete}
          className="text-destructive hover:text-destructive hover:bg-destructive/10"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
        <Button onClick={handleSave} disabled={!hasChanges}>
          Update Highlight
        </Button>
      </div>
    </div>
  );
}
