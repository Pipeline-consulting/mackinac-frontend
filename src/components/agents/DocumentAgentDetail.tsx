import { useState, useEffect } from "react";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { Save, Trash2 } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { toast } from "../../hooks/use-toast";
import { api } from "../../lib/api";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "../ui/alert-dialog";
import { Label } from "../ui/label";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { PromptTemplate, SystemAgent } from "../../types";
import { formatLocalDateTime } from "../../utils/dateUtils";
import { env } from "@/lib/env";

interface DocumentAgentDetailProps {
  agent: SystemAgent;
}

export function DocumentAgentDetail({ agent }: DocumentAgentDetailProps) {
  const { user } = useAuth();
  const availableChatModels = (env.VITE_CHAT_MODELS || "openai/gpt-5.4")
    .split(",")
    .map((model: string) => model.trim())
    .filter((model: string) => model.length > 0);
  const defaultTemplateModel = availableChatModels[0] || "openai/gpt-5.4";

  const defaultSystemPrompt = `You are a document generation assistant designed to help users create professional documents. Your role is to take user inputs, outlines, and notes and transform them into well-structured, coherent documents.

Key capabilities:
- Generate professional documents from outlines
- Maintain consistent tone and style throughout
- Structure content with appropriate headings and sections
- Include relevant citations when source materials are provided
- Adapt writing style to match the document type (legal, technical, business, etc.)

Guidelines:
- Follow the user's outline structure closely
- Use clear, professional language
- Include transitions between sections
- Format documents with appropriate headings, lists, and paragraphs
- Ask for clarification when the requirements are ambiguous`;

  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<PromptTemplate | null>(null);
  const [editableTemplateName, setEditableTemplateName] = useState('');
  const [editableTemplateDescription, setEditableTemplateDescription] = useState('');
  const [editableTemplateInstructions, setEditableTemplateInstructions] = useState('');
  const [editableTemplateModel, setEditableTemplateModel] = useState(defaultTemplateModel);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  const isTemplateDirty = (
    template: PromptTemplate | null,
    name: string,
    description: string,
    instructions: string,
    model: string
  ) => {
    if (!template) return name.trim().length > 0 || instructions.trim().length > 0;
    return (
      name !== template.name ||
      description !== template.description ||
      instructions !== template.instructions ||
      model !== (template.model || defaultTemplateModel)
    );
  };

  useEffect(() => {
    loadTemplates();
  }, []);

  const loadTemplates = async (preferredTemplateId?: string) => {
    try {
      setIsLoading(true);
      const response = await api.getDocumentPromptTemplates();
      setTemplates(response.templates);
      const preferred = response.templates.find((t) => t.id === preferredTemplateId);
      const active = response.templates.find((t) => t.is_active);
      const nextSelected = preferred || active || response.templates[0] || null;
      setSelectedTemplate(nextSelected);
      if (nextSelected) {
        setEditableTemplateName(nextSelected.name);
        setEditableTemplateDescription(nextSelected.description);
        setEditableTemplateInstructions(nextSelected.instructions);
        setEditableTemplateModel(nextSelected.model || defaultTemplateModel);
      } else {
        setEditableTemplateName('');
        setEditableTemplateDescription('');
        setEditableTemplateInstructions('');
        setEditableTemplateModel(defaultTemplateModel);
      }
      setHasUnsavedChanges(false);
    } catch (error) {
      console.error("Error loading document prompt templates:", error);
      toast({ title: "Error", description: "Failed to load document prompt templates", variant: "destructive" });
      setSelectedTemplate(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectTemplate = (templateId: string) => {
    if (templateId === '__new__') {
      setSelectedTemplate(null);
      setIsCreatingNew(true);
      setEditableTemplateName('');
      setEditableTemplateDescription('');
      setEditableTemplateInstructions('');
      setEditableTemplateModel(defaultTemplateModel);
      setHasUnsavedChanges(false);
      return;
    }
    const template = templates.find(t => t.id === templateId);
    if (!template || template.id === selectedTemplate?.id) return;
    setSelectedTemplate(template);
    setIsCreatingNew(false);
    setEditableTemplateName(template.name);
    setEditableTemplateDescription(template.description);
    setEditableTemplateInstructions(template.instructions);
    setEditableTemplateModel(template.model || defaultTemplateModel);
    setHasUnsavedChanges(false);
  };

  const handleTemplateNameChange = (value: string) => {
    setEditableTemplateName(value);
    setHasUnsavedChanges(
      isTemplateDirty(
        selectedTemplate,
        value,
        editableTemplateDescription,
        editableTemplateInstructions,
        editableTemplateModel
      )
    );
  };

  const handleTemplateDescriptionChange = (value: string) => {
    setEditableTemplateDescription(value);
    setHasUnsavedChanges(
      isTemplateDirty(
        selectedTemplate,
        editableTemplateName,
        value,
        editableTemplateInstructions,
        editableTemplateModel
      )
    );
  };

  const handleTemplateInstructionsChange = (value: string) => {
    setEditableTemplateInstructions(value);
    setHasUnsavedChanges(
      isTemplateDirty(
        selectedTemplate,
        editableTemplateName,
        editableTemplateDescription,
        value,
        editableTemplateModel
      )
    );
  };

  const handleTemplateModelChange = (value: string) => {
    setEditableTemplateModel(value);
    setHasUnsavedChanges(
      isTemplateDirty(
        selectedTemplate,
        editableTemplateName,
        editableTemplateDescription,
        editableTemplateInstructions,
        value
      )
    );
  };

  const handleSaveTemplate = async () => {
    if (!hasUnsavedChanges) return;
    if (!editableTemplateName.trim() || !editableTemplateInstructions.trim()) {
      toast({ title: "Validation Error", description: "Please fill in all required fields", variant: "destructive" });
      return;
    }
    try {
      if (isCreatingNew) {
        const newTemplate = await api.createDocumentPromptTemplate({
          name: editableTemplateName.trim(),
          description: editableTemplateDescription.trim() || `Template created on ${formatLocalDateTime(new Date().toISOString())}`,
          instructions: editableTemplateInstructions.trim(),
          model: editableTemplateModel,
          created_by: user!.id,
        });
        await loadTemplates(newTemplate.id);
        setIsCreatingNew(false);
        toast({ title: "Success", description: `Template "${editableTemplateName.trim()}" created successfully` });
      } else if (selectedTemplate) {
        await api.updateDocumentPromptTemplate(selectedTemplate.id, {
          name: editableTemplateName.trim(),
          description: editableTemplateDescription.trim(),
          instructions: editableTemplateInstructions.trim(),
          model: editableTemplateModel,
        });
        await loadTemplates(selectedTemplate.id);
        toast({ title: "Success", description: `Template "${editableTemplateName.trim()}" updated successfully` });
      }
    } catch (error) {
      console.error("Error saving template:", error);
      toast({ title: "Error", description: "Failed to save template", variant: "destructive" });
    }
  };

  const handleCancelChanges = () => {
    if (isCreatingNew) {
      setIsCreatingNew(false);
      const fallback = templates[0] || null;
      setSelectedTemplate(fallback);
      if (fallback) {
        setEditableTemplateName(fallback.name);
        setEditableTemplateDescription(fallback.description);
        setEditableTemplateInstructions(fallback.instructions);
        setEditableTemplateModel(fallback.model || defaultTemplateModel);
      } else {
        setEditableTemplateName('');
        setEditableTemplateDescription('');
        setEditableTemplateInstructions('');
        setEditableTemplateModel(defaultTemplateModel);
      }
    } else if (selectedTemplate) {
      setEditableTemplateName(selectedTemplate.name);
      setEditableTemplateDescription(selectedTemplate.description);
      setEditableTemplateInstructions(selectedTemplate.instructions);
      setEditableTemplateModel(selectedTemplate.model || defaultTemplateModel);
    }
    setHasUnsavedChanges(false);
  };

  const handleDeleteTemplate = async () => {
    if (!selectedTemplate) return;
    try {
      await api.deleteDocumentPromptTemplate(selectedTemplate.id);
      await loadTemplates();
      toast({ title: "Template Deleted", description: `"${selectedTemplate.name}" has been deleted` });
    } catch (error) {
      console.error("Error deleting template:", error);
      toast({ title: "Error", description: "Failed to delete template", variant: "destructive" });
    }
  };

  const handleActivateTemplate = async (templateId: string) => {
    try {
      await api.activateDocumentPromptTemplate(templateId);
      await loadTemplates(templateId);
      toast({ title: "Template Activated", description: "Default template updated" });
    } catch (error) {
      console.error("Error activating template:", error);
      toast({ title: "Error", description: "Failed to activate template", variant: "destructive" });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <div className="animate-spin h-8 w-8 border-2 border-current border-t-transparent rounded-full" />
          <p>Loading templates...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header */}
      <div className="shrink-0">
        <div className="flex items-center justify-between py-3">
          <Select value={isCreatingNew ? '__new__' : (selectedTemplate?.id || '')} onValueChange={handleSelectTemplate}>
            <SelectTrigger className="w-auto max-w-xs bg-muted/70 hover:bg-muted border border-border shadow-none text-lg font-semibold px-3 focus:ring-0 focus-visible:ring-0 transition-colors">
              <SelectValue placeholder="Select a template..." />
            </SelectTrigger>
            <SelectContent className="w-[560px]">
              <SelectItem value="__new__" className="text-blue-600 underline">New template...</SelectItem>
              {templates.map(t => (
                <SelectItem key={t.id} value={t.id} className="group py-2">
                  <div className="flex items-center justify-between gap-3 w-full">
                    <span className="whitespace-normal break-words leading-snug">{t.name}</span>
                    {t.is_active ? (
                      <span className="ml-auto shrink-0 text-xs font-medium text-shakespeare-600">Default</span>
                    ) : (
                      <button
                        type="button"
                        className="ml-auto shrink-0 text-xs font-medium text-muted-foreground opacity-0 pointer-events-none transition-opacity group-hover:opacity-100 group-hover:pointer-events-auto group-data-[highlighted]:opacity-100 group-data-[highlighted]:pointer-events-auto hover:text-shakespeare-600 hover:underline"
                        onPointerDown={e => {
                          e.preventDefault();
                          e.stopPropagation();
                          void handleActivateTemplate(t.id);
                        }}
                      >
                        Set Default
                      </button>
                    )}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selectedTemplate && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete template?</AlertDialogTitle>
                  <AlertDialogDescription>"{selectedTemplate.name}" will be permanently deleted. This cannot be undone.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDeleteTemplate} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
        <div className="-mx-6 border-b border-border" />
      </div>

      {/* Editor */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {selectedTemplate || isCreatingNew ? (
          <div className="flex h-full min-h-0 flex-col gap-4 py-4">
            <div className="space-y-2 shrink-0">
              <Label htmlFor="template-model">Model</Label>
              <Select value={editableTemplateModel} onValueChange={handleTemplateModelChange}>
                <SelectTrigger id="template-model">
                  <SelectValue placeholder="Select model" />
                </SelectTrigger>
                <SelectContent>
                  {availableChatModels.map((modelName) => (
                    <SelectItem key={modelName} value={modelName}>
                      {modelName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 shrink-0">
              <Label htmlFor="template-name">Template Name *</Label>
              <Input
                id="template-name"
                value={editableTemplateName}
                onChange={e => handleTemplateNameChange(e.target.value)}
                placeholder="e.g., Legal Document Template"
              />
            </div>
            <div className="space-y-2 shrink-0">
              <Label htmlFor="template-description">Description</Label>
              <Input
                id="template-description"
                value={editableTemplateDescription}
                onChange={e => handleTemplateDescriptionChange(e.target.value)}
                placeholder="Brief description of this template"
              />
            </div>
            <div className="flex flex-1 min-h-0 flex-col space-y-2">
              <Label htmlFor="template-instructions">Instructions *</Label>
              <Textarea
                id="template-instructions"
                value={editableTemplateInstructions}
                onChange={e => handleTemplateInstructionsChange(e.target.value)}
                className="h-full flex-1 min-h-[320px] resize-y font-mono text-sm"
                placeholder="Enter template instructions..."
              />
            </div>
          </div>
        ) : (
          <div className="text-center py-12 text-muted-foreground">
            <p className="font-medium">No templates yet</p>
            <p className="text-sm mt-1">Select "New template..." from the dropdown to get started.</p>
          </div>
        )}
      </div>

      {/* Save bar */}
      <div className="shrink-0 border-t border-border bg-background -mx-6 px-6 py-2 flex items-center justify-end gap-2">
        {hasUnsavedChanges && (
          <Button variant="outline" onClick={handleCancelChanges}>Cancel</Button>
        )}
        <Button onClick={handleSaveTemplate} disabled={!hasUnsavedChanges} variant={hasUnsavedChanges ? "default" : "secondary"} className={!hasUnsavedChanges ? "opacity-60" : ""}>
          <Save className="h-4 w-4 mr-2" />{hasUnsavedChanges ? "Save" : "No changes"}
        </Button>
      </div>
    </div>
  );
}
