import { useState, useEffect } from "react";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { ArrowLeft, Save, Plus, Trash2 } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { toast } from "../hooks/use-toast";
import { api } from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { Label } from "../components/ui/label";
import { Alert, AlertDescription } from "../components/ui/alert";
import { Badge } from "../components/ui/badge";
import { Input } from "../components/ui/input";
import { Checkbox } from "../components/ui/checkbox";
import { PromptTemplate } from "../types";
import { formatLocalDate, formatLocalDateTime } from "../utils/dateUtils";

export default function DocumentAgentDetailsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  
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

  // Prompt Templates State (from document-prompt-templates API)
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<PromptTemplate | null>(null);
  const [editableTemplateName, setEditableTemplateName] = useState('');
  const [editableTemplateDescription, setEditableTemplateDescription] = useState('');
  const [editableTemplateInstructions, setEditableTemplateInstructions] = useState('');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // New Template Modal State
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
      const preferred = response.templates.find((template) => template.id === preferredTemplateId);
      const active = response.templates.find((template) => template.is_active);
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
      toast({
        title: "Error",
        description: "Failed to load document prompt templates",
        variant: "destructive",
      });
      setSelectedTemplate(null);
      setEditableTemplateName('');
      setEditableTemplateDescription('');
      setEditableTemplateInstructions('');
    } finally {
      setIsLoading(false);
    }
  };


  const handleSelectTemplate = (template: PromptTemplate) => {
    if (template.id === selectedTemplate?.id) return;
    if (hasUnsavedChanges && !confirm("You have unsaved changes. Discard them and switch templates?")) {
      return;
    }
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
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }
    try {
      await api.updateDocumentPromptTemplate(selectedTemplate.id, {
        name: editableTemplateName.trim(),
        description: editableTemplateDescription.trim(),
        instructions: editableTemplateInstructions.trim(),
      });
      await loadTemplates(selectedTemplate.id);
      toast({
        title: "Success",
        description: `Template "${editableTemplateName.trim()}" updated successfully`,
      });
    } catch (error) {
      console.error("Error updating template:", error);
      toast({
        title: "Error",
        description: "Failed to update template",
        variant: "destructive",
      });
    }
  };

  const handleCancelChanges = () => {
    if (!selectedTemplate) return;
    setEditableTemplateName(selectedTemplate.name);
    setEditableTemplateDescription(selectedTemplate.description);
    setEditableTemplateInstructions(selectedTemplate.instructions);
    setHasUnsavedChanges(false);
  };

  const handleActivateTemplate = async (template: PromptTemplate) => {
    try {
      await api.activateDocumentPromptTemplate(template.id);
      await loadTemplates(template.id);
      toast({
        title: "Default Template Set",
        description: `${template.name} is now the default`,
      });
    } catch (error) {
      console.error("Error activating template:", error);
      toast({
        title: "Error",
        description: "Failed to activate template",
        variant: "destructive",
      });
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
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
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
      toast({
        title: "Success",
        description: `Template "${newTemplateName}" ${activateImmediately ? "created and set as default" : "created"} successfully`,
      });
    } catch (error) {
      console.error("Error creating template:", error);
      toast({
        title: "Error",
        description: "Failed to create template",
        variant: "destructive",
      });
    }
  };

  const handleDeleteTemplate = async () => {
    if (!selectedTemplate) return;
    if (!confirm(`Are you sure you want to delete the template "${selectedTemplate.name}"? This action cannot be undone.`)) {
      return;
    }
    try {
      await api.deleteDocumentPromptTemplate(selectedTemplate.id);
      await loadTemplates();
      toast({
        title: "Template Deleted",
        description: `"${selectedTemplate.name}" has been deleted successfully`,
      });
    } catch (error) {
      console.error("Error deleting template:", error);
      toast({
        title: "Error",
        description: "Failed to delete template",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6 flex items-center gap-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/agents')}
          className="flex items-center gap-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <div>
          <h1 className="text-2xl font-bold">Document Generation Agent</h1>
          <p className="text-muted-foreground">AI assistant for creating professional documents from outlines and notes</p>
        </div>
      </div>

      {/* Content */}
      <div className="space-y-6">
          {isLoading ? (
            <Card>
              <CardContent className="flex items-center justify-center min-h-[300px]">
                <div className="flex flex-col items-center gap-3 text-muted-foreground">
                  <div className="animate-spin h-8 w-8 border-2 border-current border-t-transparent rounded-full" />
                  <p>Loading document prompt templates...</p>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
              <div className="space-y-3">
                <Button onClick={handleOpenNewTemplateModal} className="w-full justify-start">
                  <Plus className="h-4 w-4 mr-2" />
                  New Template
                </Button>
                {templates.length === 0 ? (
                  <Card>
                    <CardContent className="flex min-h-[200px] flex-col items-center justify-center text-center text-muted-foreground">
                      <p className="font-medium">No templates yet</p>
                      <p className="text-sm mt-1">Create a template to start editing instructions.</p>
                    </CardContent>
                  </Card>
                ) : (
                  templates.map((template) => (
                    <button
                      key={template.id}
                      type="button"
                      onClick={() => handleSelectTemplate(template)}
                      className="w-full text-left"
                      aria-pressed={template.id === selectedTemplate?.id}
                    >
                      <Card
                        className={
                          template.id === selectedTemplate?.id
                            ? "border-primary ring-1 ring-primary/30"
                            : "hover:border-primary/40"
                        }
                      >
                        <CardContent className="p-4">
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <h3 className="font-medium">{template.name}</h3>
                                  {template.is_active && (
                                    <Badge variant="default" className="text-xs">Default</Badge>
                                  )}
                                </div>
                                <p className="text-sm text-muted-foreground mt-1">{template.description}</p>
                                <p className="text-xs text-muted-foreground mt-2">
                                  Created: {formatLocalDate(template.date_created)}
                                </p>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      </button>
                    ))
                  )}
                </div>
                <div>
                  {selectedTemplate ? (
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span>Edit Template</span>
                            {selectedTemplate.is_active && (
                              <Badge variant="secondary" className="text-xs">Default</Badge>
                            )}
                          </div>
                          {!selectedTemplate.is_active && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleActivateTemplate(selectedTemplate)}
                            >
                              Set Default
                            </Button>
                          )}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="space-y-2">
                          <Label htmlFor="template-name">Template Name *</Label>
                          <Input
                            id="template-name"
                            value={editableTemplateName}
                            onChange={(e) => handleTemplateNameChange(e.target.value)}
                            placeholder="e.g., Legal Document Template"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="template-description">Description</Label>
                          <Input
                            id="template-description"
                            value={editableTemplateDescription}
                            onChange={(e) => handleTemplateDescriptionChange(e.target.value)}
                            placeholder="Brief description of this template"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="template-instructions">Instructions *</Label>
                          <Textarea
                            id="template-instructions"
                            value={editableTemplateInstructions}
                            onChange={(e) => handleTemplateInstructionsChange(e.target.value)}
                            className="min-h-[400px] font-mono text-sm"
                            placeholder="Enter template instructions..."
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Button variant="destructive" onClick={handleDeleteTemplate}>
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete
                          </Button>
                          <div className="flex items-center gap-2">
                            {hasUnsavedChanges && (
                              <Button variant="outline" onClick={handleCancelChanges}>
                                Cancel
                              </Button>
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
                      </CardContent>
                    </Card>
                  ) : (
                    <Card>
                      <CardContent className="flex min-h-[300px] flex-col items-center justify-center text-center text-muted-foreground">
                        <p className="font-medium">Select a template to edit</p>
                        <p className="text-sm mt-1">Choose a template from the list or create a new one.</p>
                      </CardContent>
                    </Card>
                  )}
                </div>
              </div>
            )}
      </div>

      {/* New Template Modal */}
      <Dialog open={isNewTemplateModalOpen} onOpenChange={setIsNewTemplateModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create New Template</DialogTitle>
            <DialogDescription>
              Create a new prompt template for the document generation agent.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="name">Template Name *</Label>
              <Input
                id="name"
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
                placeholder="e.g., Legal Document Template"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Input
                id="description"
                value={newTemplateDescription}
                onChange={(e) => setNewTemplateDescription(e.target.value)}
                placeholder="Brief description of this template"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="instructions">Instructions *</Label>
              <Textarea
                id="instructions"
                value={newTemplateInstructions}
                onChange={(e) => setNewTemplateInstructions(e.target.value)}
                className="min-h-[200px] font-mono text-sm"
                placeholder="Enter template instructions..."
              />
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="activate"
                checked={activateImmediately}
                onCheckedChange={(checked) => setActivateImmediately(checked === true)}
              />
              <Label htmlFor="activate" className="text-sm font-normal">
                Set as default immediately
              </Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleCloseNewTemplateModal}>
              Cancel
            </Button>
            <Button onClick={handleCreateNewTemplate}>
              Create Template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
