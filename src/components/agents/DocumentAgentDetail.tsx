import { useState, useEffect } from "react";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { Save, Plus, Trash2 } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { toast } from "../../hooks/use-toast";
import { api } from "../../lib/api";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog";
import { Label } from "../ui/label";
import { Alert, AlertDescription } from "../ui/alert";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Checkbox } from "../ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { PromptTemplate, SystemAgent } from "../../types";
import { formatLocalDateTime } from "../../utils/dateUtils";

interface DocumentAgentDetailProps {
  agent: SystemAgent;
}

export function DocumentAgentDetail({ agent }: DocumentAgentDetailProps) {
  const { user } = useAuth();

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
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // New Template Modal
  const [isNewTemplateModalOpen, setIsNewTemplateModalOpen] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateDescription, setNewTemplateDescription] = useState('');
  const [newTemplateInstructions, setNewTemplateInstructions] = useState('');
  const [activateImmediately, setActivateImmediately] = useState(true);

  const isTemplateDirty = (template: PromptTemplate | null, name: string, description: string, instructions: string) => {
    if (!template) return false;
    return name !== template.name || description !== template.description || instructions !== template.instructions;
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
      } else {
        setEditableTemplateName('');
        setEditableTemplateDescription('');
        setEditableTemplateInstructions('');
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
    const template = templates.find(t => t.id === templateId);
    if (!template || template.id === selectedTemplate?.id) return;
    if (hasUnsavedChanges && !confirm("You have unsaved changes. Discard them and switch templates?")) return;
    setSelectedTemplate(template);
    setEditableTemplateName(template.name);
    setEditableTemplateDescription(template.description);
    setEditableTemplateInstructions(template.instructions);
    setHasUnsavedChanges(false);
  };

  const handleTemplateNameChange = (value: string) => {
    setEditableTemplateName(value);
    setHasUnsavedChanges(isTemplateDirty(selectedTemplate, value, editableTemplateDescription, editableTemplateInstructions));
  };

  const handleTemplateDescriptionChange = (value: string) => {
    setEditableTemplateDescription(value);
    setHasUnsavedChanges(isTemplateDirty(selectedTemplate, editableTemplateName, value, editableTemplateInstructions));
  };

  const handleTemplateInstructionsChange = (value: string) => {
    setEditableTemplateInstructions(value);
    setHasUnsavedChanges(isTemplateDirty(selectedTemplate, editableTemplateName, editableTemplateDescription, value));
  };

  const handleSaveTemplate = async () => {
    if (!selectedTemplate || !hasUnsavedChanges) return;
    if (!editableTemplateName.trim() || !editableTemplateInstructions.trim()) {
      toast({ title: "Validation Error", description: "Please fill in all required fields", variant: "destructive" });
      return;
    }
    try {
      await api.updateDocumentPromptTemplate(selectedTemplate.id, {
        name: editableTemplateName.trim(),
        description: editableTemplateDescription.trim(),
        instructions: editableTemplateInstructions.trim(),
      });
      await loadTemplates(selectedTemplate.id);
      toast({ title: "Success", description: `Template "${editableTemplateName.trim()}" updated successfully` });
    } catch (error) {
      console.error("Error updating template:", error);
      toast({ title: "Error", description: "Failed to update template", variant: "destructive" });
    }
  };

  const handleCancelChanges = () => {
    if (!selectedTemplate) return;
    setEditableTemplateName(selectedTemplate.name);
    setEditableTemplateDescription(selectedTemplate.description);
    setEditableTemplateInstructions(selectedTemplate.instructions);
    setHasUnsavedChanges(false);
  };

  const handleActivateTemplate = async () => {
    if (!selectedTemplate) return;
    try {
      await api.activateDocumentPromptTemplate(selectedTemplate.id);
      await loadTemplates(selectedTemplate.id);
      toast({ title: "Default Template Set", description: `${selectedTemplate.name} is now the default` });
    } catch (error) {
      console.error("Error activating template:", error);
      toast({ title: "Error", description: "Failed to activate template", variant: "destructive" });
    }
  };

  const handleOpenNewTemplateModal = () => {
    setNewTemplateName('');
    setNewTemplateDescription('');
    setNewTemplateInstructions(defaultSystemPrompt);
    setActivateImmediately(true);
    setIsNewTemplateModalOpen(true);
  };

  const handleCloseNewTemplateModal = () => {
    setIsNewTemplateModalOpen(false);
    setNewTemplateName('');
    setNewTemplateDescription('');
    setNewTemplateInstructions('');
    setActivateImmediately(true);
  };

  const handleCreateNewTemplate = async () => {
    if (!newTemplateName.trim() || !newTemplateInstructions.trim() || !user?.id) {
      toast({ title: "Validation Error", description: "Please fill in all required fields", variant: "destructive" });
      return;
    }
    try {
      const templateData = {
        name: newTemplateName.trim(),
        description: newTemplateDescription.trim() || `Template created on ${formatLocalDateTime(new Date().toISOString())}`,
        instructions: newTemplateInstructions.trim(),
        created_by: user.id,
      };
      const newTemplate = await api.createDocumentPromptTemplate(templateData);
      if (activateImmediately) {
        await api.activateDocumentPromptTemplate(newTemplate.id);
      }
      await loadTemplates(newTemplate.id);
      handleCloseNewTemplateModal();
      toast({ title: "Success", description: `Template "${newTemplateName}" ${activateImmediately ? "created and set as default" : "created"} successfully` });
    } catch (error) {
      console.error("Error creating template:", error);
      toast({ title: "Error", description: "Failed to create template", variant: "destructive" });
    }
  };

  const handleDeleteTemplate = async () => {
    if (!selectedTemplate) return;
    if (!confirm(`Are you sure you want to delete "${selectedTemplate.name}"? This cannot be undone.`)) return;
    try {
      await api.deleteDocumentPromptTemplate(selectedTemplate.id);
      await loadTemplates();
      toast({ title: "Template Deleted", description: `"${selectedTemplate.name}" has been deleted` });
    } catch (error) {
      console.error("Error deleting template:", error);
      toast({ title: "Error", description: "Failed to delete template", variant: "destructive" });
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
    <div className="space-y-6">
      {/* Template selector */}
      <div className="flex items-center gap-2 flex-wrap">
        <Select value={selectedTemplate?.id || ''} onValueChange={handleSelectTemplate}>
          <SelectTrigger className="w-64">
            <SelectValue placeholder="Select a template..." />
          </SelectTrigger>
          <SelectContent>
            {templates.map(t => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}{t.is_active ? ' (Default)' : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" onClick={handleOpenNewTemplateModal}>
          <Plus className="h-4 w-4 mr-1" />
          New
        </Button>
        {selectedTemplate && !selectedTemplate.is_active && (
          <Button variant="outline" size="sm" onClick={handleActivateTemplate}>
            Set Default
          </Button>
        )}
        {selectedTemplate && (
          <Button variant="outline" size="sm" onClick={handleDeleteTemplate} className="text-destructive hover:text-destructive">
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
        {selectedTemplate?.is_active && <Badge variant="secondary" className="text-xs">Default</Badge>}
      </div>

      {/* Editor */}
      {selectedTemplate ? (
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="template-name">Template Name *</Label>
            <Input
              id="template-name"
              value={editableTemplateName}
              onChange={e => handleTemplateNameChange(e.target.value)}
              placeholder="e.g., Legal Document Template"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="template-description">Description</Label>
            <Input
              id="template-description"
              value={editableTemplateDescription}
              onChange={e => handleTemplateDescriptionChange(e.target.value)}
              placeholder="Brief description of this template"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="template-instructions">Instructions *</Label>
            <Textarea
              id="template-instructions"
              value={editableTemplateInstructions}
              onChange={e => handleTemplateInstructionsChange(e.target.value)}
              className="min-h-[400px] font-mono text-sm"
              placeholder="Enter template instructions..."
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <div />
            <div className="flex items-center gap-2">
              {hasUnsavedChanges && (
                <Button variant="outline" onClick={handleCancelChanges}>Cancel</Button>
              )}
              <Button onClick={handleSaveTemplate} disabled={!hasUnsavedChanges}>
                <Save className="h-4 w-4 mr-2" />
                Save
              </Button>
            </div>
          </div>
          {hasUnsavedChanges && (
            <Alert>
              <AlertDescription>You have unsaved changes.</AlertDescription>
            </Alert>
          )}
        </div>
      ) : (
        <div className="text-center py-12 text-muted-foreground">
          <p className="font-medium">No templates yet</p>
          <p className="text-sm mt-1">Create a template to start editing instructions.</p>
        </div>
      )}

      {/* New Template Modal */}
      <Dialog open={isNewTemplateModalOpen} onOpenChange={setIsNewTemplateModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create New Template</DialogTitle>
            <DialogDescription>Create a new prompt template for the document generation agent.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="new-name">Template Name *</Label>
              <Input id="new-name" value={newTemplateName} onChange={e => setNewTemplateName(e.target.value)} placeholder="e.g., Legal Document Template" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-description">Description</Label>
              <Input id="new-description" value={newTemplateDescription} onChange={e => setNewTemplateDescription(e.target.value)} placeholder="Brief description" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-instructions">Instructions *</Label>
              <Textarea id="new-instructions" value={newTemplateInstructions} onChange={e => setNewTemplateInstructions(e.target.value)} className="min-h-[200px] font-mono text-sm" placeholder="Enter instructions..." />
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox id="activate" checked={activateImmediately} onCheckedChange={checked => setActivateImmediately(checked === true)} />
              <Label htmlFor="activate" className="text-sm font-normal">Set as default immediately</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleCloseNewTemplateModal}>Cancel</Button>
            <Button onClick={handleCreateNewTemplate}>Create Template</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
