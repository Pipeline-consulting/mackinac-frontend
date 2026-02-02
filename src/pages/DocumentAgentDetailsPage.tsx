import { useState, useEffect } from "react";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { ArrowLeft, Save, Plus, Trash2, Edit } from "lucide-react";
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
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
  const [activeTemplate, setActiveTemplate] = useState<PromptTemplate | null>(null);
  const [editableSystemPrompt, setEditableSystemPrompt] = useState(defaultSystemPrompt);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // New Template Modal State
  const [isNewTemplateModalOpen, setIsNewTemplateModalOpen] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateDescription, setNewTemplateDescription] = useState('');
  const [newTemplateInstructions, setNewTemplateInstructions] = useState('');
  const [activateImmediately, setActivateImmediately] = useState(true);

  // Edit Template Modal State
  const [isEditTemplateModalOpen, setIsEditTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<PromptTemplate | null>(null);
  const [editTemplateName, setEditTemplateName] = useState('');
  const [editTemplateDescription, setEditTemplateDescription] = useState('');
  const [editTemplateInstructions, setEditTemplateInstructions] = useState('');

  const getCurrentSystemPrompt = () => activeTemplate ? activeTemplate.instructions : defaultSystemPrompt;

  useEffect(() => {
    loadTemplates();
  }, []);

  const loadTemplates = async () => {
    try {
      setIsLoading(true);
      const response = await api.getDocumentPromptTemplates();
      setTemplates(response.templates);
      const active = response.templates.find(t => t.is_active);
      if (active) {
        setActiveTemplate(active);
        setEditableSystemPrompt(active.instructions);
      } else {
        setActiveTemplate(null);
        setEditableSystemPrompt(defaultSystemPrompt);
      }
      setHasUnsavedChanges(false);
    } catch (error) {
      console.error("Error loading document prompt templates:", error);
      toast({
        title: "Error",
        description: "Failed to load document prompt templates",
        variant: "destructive",
      });
      setActiveTemplate(null);
      setEditableSystemPrompt(defaultSystemPrompt);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSystemPromptChange = (value: string) => {
    setEditableSystemPrompt(value);
    setHasUnsavedChanges(value !== getCurrentSystemPrompt());
  };

  const handleSaveSystemPrompt = async () => {
    if (!hasUnsavedChanges || !activeTemplate) return;
    try {
      await api.updateDocumentPromptTemplate(activeTemplate.id, {
        name: activeTemplate.name,
        description: activeTemplate.description,
        instructions: editableSystemPrompt,
      });
      await loadTemplates();
      setHasUnsavedChanges(false);
      toast({
        title: "Success",
        description: `Template "${activeTemplate.name}" updated successfully`,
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
    setEditableSystemPrompt(getCurrentSystemPrompt());
    setHasUnsavedChanges(false);
  };

  const handleActivateTemplate = async (template: PromptTemplate) => {
    try {
      await api.activateDocumentPromptTemplate(template.id);
      await loadTemplates();
      toast({
        title: "Template Activated",
        description: `${template.name} is now active`,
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
      await loadTemplates();
      if (activateImmediately) {
        setActiveTemplate(newTemplate);
        setEditableSystemPrompt(newTemplate.instructions);
        setHasUnsavedChanges(false);
      }
      handleCloseNewTemplateModal();
      toast({
        title: "Success",
        description: `Template "${newTemplateName}" ${activateImmediately ? "created and activated" : "created"} successfully`,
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

  const handleOpenEditTemplateModal = (template: PromptTemplate) => {
    setEditingTemplate(template);
    setEditTemplateName(template.name);
    setEditTemplateDescription(template.description);
    setEditTemplateInstructions(template.instructions);
    setIsEditTemplateModalOpen(true);
  };

  const handleCloseEditTemplateModal = () => {
    setIsEditTemplateModalOpen(false);
    setEditingTemplate(null);
    setEditTemplateName('');
    setEditTemplateDescription('');
    setEditTemplateInstructions('');
  };

  const handleUpdateTemplate = async () => {
    if (!editTemplateName.trim() || !editTemplateInstructions.trim() || !editingTemplate) {
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields",
        variant: "destructive",
      });
      return;
    }
    try {
      await api.updateDocumentPromptTemplate(editingTemplate.id, {
        name: editTemplateName.trim(),
        description: editTemplateDescription.trim(),
        instructions: editTemplateInstructions.trim(),
      });
      await loadTemplates();
      handleCloseEditTemplateModal();
      toast({
        title: "Success",
        description: `Template "${editTemplateName}" updated successfully`,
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

  const handleDeleteTemplate = async () => {
    if (!editingTemplate) return;
    if (!confirm(`Are you sure you want to delete the template "${editingTemplate.name}"? This action cannot be undone.`)) {
      return;
    }
    try {
      await api.deleteDocumentPromptTemplate(editingTemplate.id);
      await loadTemplates();
      handleCloseEditTemplateModal();
      toast({
        title: "Template Deleted",
        description: `"${editingTemplate.name}" has been deleted successfully`,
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
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center gap-4 p-6 border-b">
        <Button variant="ghost" size="icon" onClick={() => navigate('/agents')}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center text-sm font-semibold">
              DOC
            </div>
            <div>
              <h1 className="text-xl font-semibold">Document Generation Agent</h1>
              <p className="text-sm text-muted-foreground">AI assistant for creating professional documents from outlines and notes</p>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-6">
        <Tabs defaultValue="system-prompt" className="h-full flex flex-col">
          <div className="border-b">
            <TabsList className="flex w-full justify-start space-x-8 px-4 h-16 bg-transparent">
              <TabsTrigger 
                value="system-prompt" 
                className="px-2 py-6 data-[state=active]:shadow-none relative h-16 data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all duration-200"
              >
                System Prompt
              </TabsTrigger>
              <TabsTrigger 
                value="templates" 
                className="px-2 py-6 data-[state=active]:shadow-none relative h-16 data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-all duration-200"
              >
                Templates
              </TabsTrigger>
            </TabsList>
          </div>
          
          <div className="flex-1 overflow-auto">
            <TabsContent value="system-prompt" className="p-3 space-y-4 h-full m-0">
              {isLoading ? (
                <Card>
                  <CardContent className="flex items-center justify-center min-h-[400px]">
                    <div className="flex flex-col items-center gap-3 text-muted-foreground">
                      <div className="animate-spin h-8 w-8 border-2 border-current border-t-transparent rounded-full" />
                      <p>Loading document prompt templates...</p>
                    </div>
                  </CardContent>
                </Card>
              ) : (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span>Active instruction</span>
                    {activeTemplate ? (
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-normal text-muted-foreground">{activeTemplate.name}</span>
                        <Badge variant="secondary" className="text-xs">Active</Badge>
                      </div>
                    ) : (
                      <span className="text-sm font-normal text-muted-foreground">No active template</span>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {activeTemplate ? (
                    <>
                      <Textarea
                        value={editableSystemPrompt}
                        onChange={(e) => handleSystemPromptChange(e.target.value)}
                        className="min-h-[400px] font-mono text-sm"
                        placeholder="Enter system prompt instructions..."
                      />
                      <div className="flex items-center gap-2 justify-end">
                        {hasUnsavedChanges && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleCancelChanges}
                          >
                            Cancel
                          </Button>
                        )}
                        <Button
                          size="sm"
                          onClick={handleSaveSystemPrompt}
                          disabled={!hasUnsavedChanges}
                        >
                          <Save className="h-4 w-4 mr-2" />
                          Save
                        </Button>
                      </div>
                      {hasUnsavedChanges && (
                        <Alert>
                          <AlertDescription>You have unsaved changes.</AlertDescription>
                        </Alert>
                      )}
                    </>
                  ) : (
                    <div className="min-h-[200px] flex flex-col items-center justify-center text-center text-muted-foreground p-6">
                      <p className="font-medium">No active template</p>
                      <p className="text-sm mt-1">Create a template or activate one from the <strong>Templates</strong> tab to display and edit instructions here.</p>
                    </div>
                  )}
                </CardContent>
              </Card>
              )}
            </TabsContent>

            <TabsContent value="templates" className="p-3 space-y-4 h-full m-0">
              <div className="space-y-6">
                <div className="flex justify-between items-center">
                  <div>
                    <h2 className="text-lg font-semibold">Document Prompt Templates</h2>
                    <p className="text-sm text-muted-foreground">Manage different versions of the document generation system prompt</p>
                  </div>
                  <Button onClick={handleOpenNewTemplateModal}>
                    <Plus className="h-4 w-4 mr-2" />
                    New Template
                  </Button>
                </div>

                {isLoading ? (
                  <div className="flex items-center justify-center h-32">
                    <div className="animate-spin h-8 w-8 border border-current border-t-transparent rounded-full" />
                  </div>
                ) : (
                <div className="grid gap-4">
                  {templates.map((template) => (
                    <Card key={template.id} className={template.is_active ? "border-primary" : ""}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <h3 className="font-medium">{template.name}</h3>
                              {template.is_active && (
                                <Badge variant="default" className="text-xs">Active</Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground mt-1">{template.description}</p>
                            <p className="text-xs text-muted-foreground mt-2">
                              Created: {formatLocalDate(template.date_created)}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            {!template.is_active && (
                              <Button 
                                variant="outline" 
                                size="sm"
                                onClick={() => handleActivateTemplate(template)}
                              >
                                Activate
                              </Button>
                            )}
                            <Button 
                              variant="ghost" 
                              size="icon"
                              onClick={() => handleOpenEditTemplateModal(template)}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
                )}
              </div>
            </TabsContent>
          </div>
        </Tabs>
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
                placeholder="Enter system prompt instructions..."
              />
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="activate"
                checked={activateImmediately}
                onCheckedChange={(checked) => setActivateImmediately(checked === true)}
              />
              <Label htmlFor="activate" className="text-sm font-normal">
                Activate this template immediately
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

      {/* Edit Template Modal */}
      <Dialog open={isEditTemplateModalOpen} onOpenChange={setIsEditTemplateModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Template</DialogTitle>
            <DialogDescription>
              Update the template details and instructions.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Template Name *</Label>
              <Input
                id="edit-name"
                value={editTemplateName}
                onChange={(e) => setEditTemplateName(e.target.value)}
                placeholder="e.g., Legal Document Template"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-description">Description</Label>
              <Input
                id="edit-description"
                value={editTemplateDescription}
                onChange={(e) => setEditTemplateDescription(e.target.value)}
                placeholder="Brief description of this template"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-instructions">Instructions *</Label>
              <Textarea
                id="edit-instructions"
                value={editTemplateInstructions}
                onChange={(e) => setEditTemplateInstructions(e.target.value)}
                className="min-h-[200px] font-mono text-sm"
                placeholder="Enter system prompt instructions..."
              />
            </div>
          </div>
          <DialogFooter className="flex justify-between">
            <Button variant="destructive" onClick={handleDeleteTemplate}>
              <Trash2 className="h-4 w-4 mr-2" />
              Delete
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={handleCloseEditTemplateModal}>
                Cancel
              </Button>
              <Button onClick={handleUpdateTemplate}>
                Save Changes
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
