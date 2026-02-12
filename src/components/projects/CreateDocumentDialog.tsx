import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useProjects } from "@/contexts/ProjectsContext";
import { api } from "@/lib/api";
import { PromptTemplate } from "@/types";

interface CreateDocumentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
}

export function CreateDocumentDialog({
  open,
  onOpenChange,
  projectId,
}: CreateDocumentDialogProps) {
  const [title, setTitle] = useState("");
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { createDocument } = useProjects();
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    const loadTemplates = async () => {
      setIsLoadingTemplates(true);
      try {
        const response = await api.getDocumentPromptTemplates();
        if (cancelled) return;
        setTemplates(response.templates);
        const activeTemplate = response.templates.find((template) => template.is_active);
        const defaultTemplate = activeTemplate ?? response.templates[0];
        setSelectedTemplateId(defaultTemplate?.id ?? "");
      } catch (error) {
        console.error("Failed to load document templates:", error);
        if (!cancelled) {
          setTemplates([]);
          setSelectedTemplateId("");
        }
      } finally {
        if (!cancelled) {
          setIsLoadingTemplates(false);
        }
      }
    };

    loadTemplates();

    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !selectedTemplateId) return;

    setIsSubmitting(true);

    try {
      const documentId = await createDocument(projectId, title.trim(), "", selectedTemplateId);
      if (documentId) {
        setTitle("");
        setSelectedTemplateId("");
        onOpenChange(false);
        navigate(`/projects/${projectId}/documents/${documentId}`);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      setTitle("");
      setSelectedTemplateId("");
    }
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Create New Document</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          <div className="space-y-2">
            <Label htmlFor="doc-title">Document Title</Label>
            <Input
              id="doc-title"
              placeholder="Enter document title..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="doc-template">Template</Label>
            <Select
              value={selectedTemplateId}
              onValueChange={setSelectedTemplateId}
              disabled={isLoadingTemplates || templates.length === 0}
            >
              <SelectTrigger id="doc-template">
                <SelectValue
                  placeholder={
                    isLoadingTemplates
                      ? "Loading templates..."
                      : templates.length === 0
                        ? "No templates available"
                        : "Select a template"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {templates.map((template) => (
                  <SelectItem key={template.id} value={template.id}>
                    {template.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            type="submit"
            className="w-full"
            disabled={!title.trim() || !selectedTemplateId || isSubmitting || isLoadingTemplates}
          >
            Create Document
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
