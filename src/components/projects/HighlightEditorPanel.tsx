import { useState, useEffect } from "react";
import { X, Save, Highlighter, Trash2, ExternalLink, MessageSquare, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { TagInput } from "@/components/highlights/TagInput";
import type { Highlight } from "@/contexts/HighlightsContext";

interface HighlightEditorPanelProps {
  highlight: Highlight | null;
  existingTags: string[];
  onSave: (updates: { note: string; color: Highlight['color']; tags: string[] }) => void;
  onDelete: () => void;
  onOpenSource: () => void;
  onClose: () => void;
}

const colorOptions: { value: Highlight['color']; label: string; className: string }[] = [
  { value: 'green', label: 'Green', className: 'bg-green-500' },
  { value: 'blue', label: 'Blue', className: 'bg-blue-500' },
  { value: 'red', label: 'Red', className: 'bg-red-500' },
  { value: 'purple', label: 'Purple', className: 'bg-purple-500' },
  { value: 'yellow', label: 'Yellow', className: 'bg-yellow-500' },
];

export function HighlightEditorPanel({ 
  highlight, 
  existingTags,
  onSave, 
  onDelete,
  onOpenSource,
  onClose 
}: HighlightEditorPanelProps) {
  const [note, setNote] = useState("");
  const [color, setColor] = useState<Highlight['color']>('yellow');
  const [tags, setTags] = useState<string[]>([]);
  const [hasChanges, setHasChanges] = useState(false);

  // Reset form when highlight changes
  useEffect(() => {
    if (highlight) {
      setNote(highlight.note);
      setColor(highlight.color);
      setTags(highlight.tags);
    } else {
      setNote("");
      setColor('yellow');
      setTags([]);
    }
    setHasChanges(false);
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

  const handleSave = () => {
    onSave({ note, color, tags });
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
      <div className="flex-1 flex flex-col p-4 gap-5 overflow-auto">
        {/* Source Badge & Open Link */}
        <div className="flex items-center justify-between">
          {isConversationHighlight ? (
            <span className="text-xs bg-primary/10 text-primary px-2 py-1 rounded-full flex items-center gap-1">
              <MessageSquare className="h-3 w-3" />
              From Chat Conversation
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
          <Label className="text-sm font-medium">Highlighted Text</Label>
          <div className={cn(
            "p-3 rounded-md border-l-4 bg-muted/50 text-sm italic",
            color === 'green' && "border-l-green-500",
            color === 'blue' && "border-l-blue-500",
            color === 'red' && "border-l-red-500",
            color === 'purple' && "border-l-purple-500",
            color === 'yellow' && "border-l-yellow-500"
          )}>
            "{highlight.text}"
          </div>
        </div>

        {/* Color Picker */}
        <div className="space-y-2">
          <Label className="text-sm font-medium">Color</Label>
          <div className="flex gap-2">
            {colorOptions.map((option) => (
              <button
                key={option.value}
                onClick={() => handleColorChange(option.value)}
                className={cn(
                  "w-8 h-8 rounded-full transition-all",
                  option.className,
                  color === option.value 
                    ? "ring-2 ring-offset-2 ring-primary" 
                    : "opacity-60 hover:opacity-100"
                )}
                title={option.label}
              />
            ))}
          </div>
        </div>

        {/* Note */}
        <div className="space-y-2">
          <Label htmlFor="highlight-note" className="text-sm font-medium">Note</Label>
          <Textarea
            id="highlight-note"
            placeholder="Add a note about this highlight..."
            value={note}
            onChange={(e) => handleNoteChange(e.target.value)}
            className="min-h-[100px] resize-none"
          />
        </div>

        {/* Tags */}
        <div className="space-y-2">
          <Label className="text-sm font-medium">Tags</Label>
          <TagInput
            tags={tags}
            onChange={handleTagsChange}
            existingTags={existingTags}
            placeholder="Add tags..."
          />
        </div>

        {/* Delete Button */}
        <div className="mt-auto pt-4 border-t border-border">
          <Button
            variant="destructive"
            size="sm"
            onClick={onDelete}
            className="w-full"
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Delete Highlight
          </Button>
        </div>
      </div>

      {/* Footer with status */}
      {hasChanges && (
        <div className="px-4 py-2 border-t border-border bg-muted/30">
          <p className="text-xs text-muted-foreground">
            Unsaved changes
          </p>
        </div>
      )}
    </div>
  );
}
