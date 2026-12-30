import { useState, useEffect } from "react";
import { Copy, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useHighlights, Highlight } from "@/contexts/HighlightsContext";
import { useSupabaseProjects } from "@/hooks/useProjects";
import { useProjectArchives } from "@/hooks/useProjectArchives";
import { withoutArchived } from "@/lib/projectArchives";
import { TagInput } from "./TagInput";

interface HighlightDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedText: string;
  documentId: string;
  editingHighlightId?: string | null;
  // New props for conversation highlights
  conversationId?: string;
  messageId?: string;
  // Hide the project selector when already in a project context
  hideProjectSelector?: boolean;
  // Pre-select a project (used when highlighting from within a project)
  defaultProjectId?: string;
}

const HIGHLIGHT_COLORS: { value: Highlight['color']; bg: string; border: string }[] = [
  { value: 'green', bg: 'bg-emerald-200', border: 'border-emerald-500' },
  { value: 'blue', bg: 'bg-blue-200', border: 'border-blue-500' },
  { value: 'red', bg: 'bg-red-200', border: 'border-red-500' },
  { value: 'purple', bg: 'bg-purple-200', border: 'border-purple-500' },
  { value: 'yellow', bg: 'bg-yellow-200', border: 'border-yellow-500' },
];

export function HighlightDrawer({
  open,
  onOpenChange,
  selectedText,
  documentId,
  editingHighlightId,
  conversationId,
  messageId,
  hideProjectSelector = false,
  defaultProjectId,
}: HighlightDrawerProps) {
  const { projects: allProjects, createProject } = useSupabaseProjects();
  const { archivedIds } = useProjectArchives();
  const { createHighlight, updateHighlight, deleteHighlight, highlights, getAllTags } = useHighlights();

  const isConversationHighlight = !!conversationId;

  const [note, setNote] = useState("");
  const [color, setColor] = useState<Highlight['color']>('green');
  const [tags, setTags] = useState<string[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>(defaultProjectId || "");
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");

  // Load existing highlight data when editing
  const existingHighlight = editingHighlightId 
    ? highlights.find(h => h.id === editingHighlightId)
    : null;

  // Use selectedText directly since parent now provides stable payload
  const displayText = existingHighlight?.text || selectedText;
  const isEditing = !!existingHighlight;
  // Archived projects stay out of the picker, except the one selected and the
  // project the highlight being edited is in, so it can be picked again (PIP-1636).
  const projects = withoutArchived(
    allProjects,
    archivedIds,
    [selectedProject, existingHighlight?.projectId].filter((id): id is string => Boolean(id))
  );
  const canSave = true;

  useEffect(() => {
    if (existingHighlight && open) {
      setNote(existingHighlight.note || "");
      setColor(existingHighlight.color);
      setTags(existingHighlight.tags || []);
      setSelectedProject(existingHighlight.projectId || defaultProjectId || "");
    } else if (open && !existingHighlight) {
      // Reset to default when opening for a new highlight
      setSelectedProject(defaultProjectId || "");
    }
  }, [existingHighlight, open, defaultProjectId]);

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(displayText);
      toast.success("Copied to clipboard");
    } catch (error) {
      toast.error("Failed to copy text");
    }
  };

  const handleSave = () => {
    if (isEditing && editingHighlightId) {
      void updateHighlight(editingHighlightId, {
        note,
        color,
        tags,
        projectId: selectedProject || null,
      });
    } else {
      void createHighlight({
        documentId: isConversationHighlight ? `conversation:${conversationId}` : documentId,
        text: selectedText,
        note,
        color,
        tags,
        projectId: selectedProject || null,
        sourceType: isConversationHighlight ? 'conversation' : 'document',
        conversationId: conversationId || undefined,
        messageId: messageId || undefined,
      });
    }
    handleClose();
  };

  const handleDelete = () => {
    if (isEditing && editingHighlightId) {
      deleteHighlight(editingHighlightId);
      toast.success("Highlight deleted");
    }
    handleClose();
  };

  const handleClose = () => {
    setNote("");
    setColor('green');
    setTags([]);
    setSelectedProject("");
    setIsCreatingProject(false);
    setNewProjectName("");
    onOpenChange(false);
  };

  const handleCreateProject = async () => {
    if (newProjectName.trim()) {
      const newProjectId = await createProject(newProjectName.trim());
      if (newProjectId) {
        setSelectedProject(newProjectId);
        setIsCreatingProject(false);
        setNewProjectName("");
        toast.success("Project created");
      } else {
        toast.error("Failed to create project");
      }
    }
  };

  const handleProjectChange = (value: string) => {
    if (value === "create-new") {
      setIsCreatingProject(true);
    } else {
      setSelectedProject(value);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} modal={false}>
      <SheetContent className="w-full sm:max-w-md flex flex-col bg-white p-3 data-[state=closed]:duration-150 data-[state=open]:duration-200">
        <SheetHeader className="pb-4 border-b border-border">
          <div className="flex items-center justify-between">
            <SheetTitle>{isEditing ? "Edit Highlight" : "New Highlight"}</SheetTitle>
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto overflow-x-visible py-4 px-1 space-y-6">
          {/* Highlighted Text Section */}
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
            <div className="p-3 bg-muted rounded-md border border-border text-sm max-h-32 overflow-y-auto">
              {displayText}
            </div>
          </div>

          {/* Note Section - fills remaining space */}
          <div className="flex-1 flex flex-col space-y-2 min-h-0">
            <Label htmlFor="note" className="text-sm font-medium">
              Note
            </Label>
            <Textarea
              id="note"
              placeholder="Add your notes here..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="flex-1 resize-none min-h-24"
            />
          </div>

          {/* Color Section */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">Color</Label>
            <div className="flex items-center gap-3">
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.value}
                  onClick={() => setColor(c.value)}
                  className={`w-8 h-8 rounded-full ${c.bg} border-2 transition-all focus:outline-none ${
                    color === c.value ? c.border : 'border-transparent'
                  }`}
                />
              ))}
            </div>
          </div>


          {/* Project Section - hidden when already in a project context */}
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
        <div className="flex items-center justify-between pt-4 border-t border-border">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleDelete}
            className="text-destructive hover:text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
          <Button onClick={handleSave} disabled={!canSave}>
            {isEditing ? "Update Highlight" : "Save Highlight"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
