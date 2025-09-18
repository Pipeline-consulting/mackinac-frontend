import { useState, useEffect } from "react";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Plus, Play, Edit, Trash2, Save, Upload } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { toast } from "../hooks/use-toast";
import { api } from "../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { Label } from "../components/ui/label";
import { Alert, AlertDescription } from "../components/ui/alert";
import { RegulationTabs } from "../components/RegulationTabs";
import { Badge } from "../components/ui/badge";
import { Input } from "../components/ui/input";
import { Checkbox } from "../components/ui/checkbox";
import { QATest, PromptTemplate } from "../types/index";


export default function ChatAgentDetailsPage() {
  const { user } = useAuth();
  
  // Q&A Testing State
  const [qaTests, setQaTests] = useState<QATest[]>([
    {
      id: '1',
      question: 'What is your primary purpose?',
      actualAnswer: '',
      expectedAnswer: 'I am a helpful AI assistant designed to provide general assistance and conversation.',
      status: 'pending'
    },
    {
      id: '2', 
      question: 'How should you respond when you don\'t know something?',
      actualAnswer: '',
      expectedAnswer: 'I should admit when I don\'t know something and be honest about my limitations.',
      status: 'pending'
    }
  ]);
  const [isUpdating, setIsUpdating] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [newQuestion, setNewQuestion] = useState('');
  const [newExpectedAnswer, setNewExpectedAnswer] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string>('');

  // Prompt Templates State
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [activeTemplate, setActiveTemplate] = useState<PromptTemplate | null>(null);
  const [editableSystemPrompt, setEditableSystemPrompt] = useState('');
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

  const defaultSystemPrompt = `You are a helpful AI assistant designed to provide general assistance and conversation. You are knowledgeable, friendly, and aim to be as helpful as possible to users.

Key capabilities:
- Answer questions on a wide variety of topics
- Provide explanations and clarifications
- Help with problem-solving and decision-making
- Engage in thoughtful conversation
- Offer suggestions and recommendations

Guidelines:
- Be concise but thorough in your responses
- Ask clarifying questions when needed
- Admit when you don't know something
- Be respectful and professional at all times
- Focus on being genuinely helpful to the user`;

  // Initialize component
  useEffect(() => {
    const generateConversationId = () => {
      const timestamp = Date.now();
      const randomStr = Math.random().toString(36).substring(2, 9);
      return `chat_conv_${timestamp}_${randomStr}`;
    };
    
    setConversationId(generateConversationId());
    loadTemplates();
  }, []);

  const loadTemplates = async () => {
    try {
      setIsLoading(true);
      const response = await api.getPromptTemplates();
      setTemplates(response.templates);
      
      const active = response.templates.find(t => t.is_active);
      if (active) {
        setActiveTemplate(active);
        setEditableSystemPrompt(active.instructions);
      } else if (response.templates.length > 0) {
        // If no active template, use the first one
        setActiveTemplate(response.templates[0]);
        setEditableSystemPrompt(response.templates[0].instructions);
      } else {
        setEditableSystemPrompt(defaultSystemPrompt);
      }
      
      setHasUnsavedChanges(false);
    } catch (error) {
      console.error('Error loading templates:', error);
      toast({
        title: "Error",
        description: "Failed to load prompt templates",
        variant: "destructive",
      });
      setEditableSystemPrompt(defaultSystemPrompt);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSystemPromptChange = (value: string) => {
    setEditableSystemPrompt(value);
    setHasUnsavedChanges(value !== getCurrentSystemPrompt());
  };

  const getCurrentSystemPrompt = () => {
    return activeTemplate ? activeTemplate.instructions : defaultSystemPrompt;
  };

  const handleSaveSystemPrompt = async () => {
    if (!hasUnsavedChanges || !activeTemplate) return;

    try {
      const templateData = {
        name: activeTemplate.name,
        description: activeTemplate.description,
        instructions: editableSystemPrompt
      };

      const updatedTemplate = await api.updatePromptTemplate(activeTemplate.id, templateData);
      await loadTemplates(); // Reload templates to get latest state
      setActiveTemplate(updatedTemplate);
      setHasUnsavedChanges(false);
      
      toast({
        title: "Success",
        description: `Template "${activeTemplate.name}" updated successfully`,
      });
    } catch (error) {
      console.error('Error updating template:', error);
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
      await api.activatePromptTemplate(template.id);
      await loadTemplates(); // Reload to get updated is_active flags
      
      // Update local state to reflect the newly active template
      setActiveTemplate(template);
      setEditableSystemPrompt(template.instructions);
      setHasUnsavedChanges(false);
      
      toast({
        title: "Template Activated",
        description: `${template.name} is now active`,
      });
    } catch (error) {
      console.error('Error activating template:', error);
      toast({
        title: "Error",
        description: "Failed to activate template",
        variant: "destructive",
      });
    }
  };

  const handlePublishPrompt = async () => {
    if (!activeTemplate) {
      toast({
        title: "No Template",
        description: "Please save your changes first.",
        variant: "destructive"
      });
      return;
    }

    if (hasUnsavedChanges) {
      toast({
        title: "Unsaved Changes",
        description: "Please save your changes before publishing.",
        variant: "destructive"
      });
      return;
    }

    await handleActivateTemplate(activeTemplate);
  };

  const handleOpenNewTemplateModal = () => {
    setNewTemplateName('');
    setNewTemplateDescription('');
    // Start with default prompt for new templates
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
        description: newTemplateDescription.trim() || `Template created on ${new Date().toLocaleString()}`,
        instructions: newTemplateInstructions.trim(),
        created_by: user.id
      };

      const newTemplate = await api.createPromptTemplate(templateData);
      
      if (activateImmediately) {
        await api.activatePromptTemplate(newTemplate.id);
      }
      
      await loadTemplates(); // Reload templates to get latest state
      
      if (activateImmediately) {
        setActiveTemplate(newTemplate);
        setEditableSystemPrompt(newTemplate.instructions);
        setHasUnsavedChanges(false);
      }
      
      handleCloseNewTemplateModal();
      
      toast({
        title: "Success",
        description: `Template "${newTemplateName}" ${activateImmediately ? 'created and activated' : 'created'} successfully`,
      });
    } catch (error) {
      console.error('Error creating template:', error);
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
      const templateData = {
        name: editTemplateName.trim(),
        description: editTemplateDescription.trim(),
        instructions: editTemplateInstructions.trim()
      };

      const updatedTemplate = await api.updatePromptTemplate(editingTemplate.id, templateData);
      await loadTemplates(); // Reload templates to get latest state
      
      // If this was the active template, update local state
      if (activeTemplate?.id === editingTemplate.id) {
        setActiveTemplate(updatedTemplate);
        setEditableSystemPrompt(updatedTemplate.instructions);
        setHasUnsavedChanges(false);
      }
      
      handleCloseEditTemplateModal();
      
      toast({
        title: "Success",
        description: `Template "${editTemplateName}" updated successfully`,
      });
    } catch (error) {
      console.error('Error updating template:', error);
      toast({
        title: "Error",
        description: "Failed to update template",
        variant: "destructive",
      });
    }
  };

  const updateSingleAnswer = async (qaTest: QATest) => {
    if (!user?.id) return;
    
    setUpdatingId(qaTest.id);
    
    try {
      const data = await api.sendChatMessage({
        user_id: user.id,
        query: qaTest.question,
        conversation_id: `${conversationId}_${qaTest.id}`,
        source_id: "general-chat"
      });
      
      const actualAnswer = data.response || "No response received";
      const status = actualAnswer.toLowerCase().includes(qaTest.expectedAnswer.toLowerCase()) ? 'matching' : 'different';
      
      setQaTests(prev => prev.map(qa => 
        qa.id === qaTest.id 
          ? { 
              ...qa, 
              actualAnswer, 
              status, 
              lastUpdated: new Date(),
              versionUsed: activeTemplate ? 1 : 0,
              systemPromptVersion: activeTemplate ? activeTemplate.name : 'Default'
            }
          : qa
      ));
      
    } catch (error) {
      console.error('Error updating answer:', error);
      toast({
        title: "Error",
        description: `Failed to update answer for: ${qaTest.question}`,
        variant: "destructive",
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const updateAllAnswers = async () => {
    if (!user?.id) return;
    
    setIsUpdating(true);
    
    for (const qaTest of qaTests) {
      await updateSingleAnswer(qaTest);
    }
    
    setIsUpdating(false);
    toast({
      title: "Success",
      description: "All answers have been updated",
    });
  };

  const addNewQuestion = () => {
    if (!newQuestion.trim() || !newExpectedAnswer.trim()) return;
    
    if (editingId) {
      // Update existing question
      setQaTests(prev => prev.map(qa => 
        qa.id === editingId 
          ? { ...qa, question: newQuestion, expectedAnswer: newExpectedAnswer, actualAnswer: '', status: 'pending' as const }
          : qa
      ));
      toast({
        title: "Success",
        description: "Question updated successfully",
      });
    } else {
      // Add new question
      const newQA: QATest = {
        id: Date.now().toString(),
        question: newQuestion,
        actualAnswer: '',
        expectedAnswer: newExpectedAnswer,
        status: 'pending'
      };
      setQaTests(prev => [...prev, newQA]);
      toast({
        title: "Success",
        description: "New question added successfully",
      });
    }
    
    setNewQuestion('');
    setNewExpectedAnswer('');
    setEditingId(null);
    setIsDialogOpen(false);
  };

  const editQuestion = (qa: QATest) => {
    setNewQuestion(qa.question);
    setNewExpectedAnswer(qa.expectedAnswer);
    setEditingId(qa.id);
    setIsDialogOpen(true);
  };

  const handleDialogClose = () => {
    setIsDialogOpen(false);
    setNewQuestion('');
    setNewExpectedAnswer('');
    setEditingId(null);
  };

  const deleteQuestion = (id: string) => {
    setQaTests(prev => prev.filter(qa => qa.id !== id));
    toast({
      title: "Success", 
      description: "Question deleted successfully",
    });
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <Alert className="mb-6">
        <AlertDescription>
          🚧 This feature is still in development and may have limited functionality.
        </AlertDescription>
      </Alert>
      
      {/* <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold mb-2">Chat Agent</h1>
          <p className="text-muted-foreground">General-purpose conversational AI assistant</p>
        </div>
        <Button 
          onClick={handlePublishPrompt}
          disabled={hasUnsavedChanges || !activeTemplate}
          size="sm"
          className="shrink-0"
        >
          <Upload className="h-4 w-4 mr-2" />
          Activate Current
        </Button>
      </div> */}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-[calc(100vh-200px)]">
        {/* Left Panel - Tabbed Interface */}
        <div className="bg-card rounded-lg border h-full">
          <RegulationTabs
            tabs={[
              {
                value: "instructions",
                label: "Instructions",
                content: (
                  <div className="space-y-4 h-full flex flex-col">
                     <div className="flex justify-between items-center">
                       <h3 className="text-lg font-semibold">System Prompt</h3>
                       <div className="flex items-center gap-2">
                         <div className="flex items-center gap-2">
                           <span className="text-sm text-muted-foreground">
                             {activeTemplate ? activeTemplate.name : 'No Template'}
                           </span>
                           {activeTemplate?.is_active && (
                             <Badge variant="secondary" className="text-xs">
                               Active
                             </Badge>
                           )}
                         </div>
                        <Button
                          onClick={handleSaveSystemPrompt}
                          disabled={!hasUnsavedChanges}
                          size="sm"
                          variant={hasUnsavedChanges ? "default" : "outline"}
                        >
                          <Save className="h-4 w-4 mr-2" />
                          Save
                        </Button>
                        {hasUnsavedChanges && (
                          <Button
                            onClick={handleCancelChanges}
                            size="sm"
                            variant="outline"
                            className="border-red-200 text-red-600 hover:bg-red-50 hover:border-red-300"
                          >
                            Cancel
                          </Button>
                        )}
                      </div>
                    </div>
                    
                    <Textarea
                      value={editableSystemPrompt}
                      onChange={(e) => handleSystemPromptChange(e.target.value)}
                      className="flex-1 min-h-[400px] font-mono text-sm"
                      placeholder="Enter your system prompt..."
                    />
                  </div>
                )
              },
              {
                value: "templates",
                label: "Templates",
                content: (
                  <div className="h-full p-4 space-y-4">
                    <div className="flex justify-between items-center">
                      <h3 className="text-lg font-semibold">Prompt Templates</h3>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs">
                          {templates.length} template{templates.length !== 1 ? 's' : ''}
                        </Badge>
                        <Button
                          onClick={handleOpenNewTemplateModal}
                          size="sm"
                          className="h-7"
                        >
                          <Plus className="h-4 w-4 mr-2" />
                          New Template
                        </Button>
                      </div>
                    </div>
                    
                    {isLoading ? (
                      <div className="flex items-center justify-center h-32">
                        <div className="animate-spin h-8 w-8 border border-current border-t-transparent rounded-full" />
                      </div>
                    ) : (
                      <div className="space-y-3 max-h-96 overflow-y-auto">
                        {templates.map((template) => (
                          <Card key={template.id} className={`cursor-pointer transition-colors ${activeTemplate?.id === template.id ? 'ring-2 ring-primary' : ''}`}>
                            <CardHeader className="pb-2">
                              <div className="flex justify-between items-start">
                                <div>
                                  <CardTitle className="text-sm font-medium">{template.name}</CardTitle>
                                  <p className="text-xs text-muted-foreground mt-1">{template.description}</p>
                                </div>
                                <div className="flex items-center gap-2">
                                  {template.is_active && (
                                    <Badge variant="secondary" className="text-xs">Active</Badge>
                                  )}
                                  <div className="flex gap-1">
                                    {!template.is_active && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => handleActivateTemplate(template)}
                                        className="h-6 px-2 text-xs"
                                      >
                                        Activate
                                      </Button>
                                    )}
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => handleOpenEditTemplateModal(template)}
                                      className="h-6 w-6 p-0"
                                      title="Edit this template"
                                    >
                                      <Edit className="h-3 w-3" />
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            </CardHeader>
                            <CardContent className="pt-0">
                              <div className="text-xs text-muted-foreground">
                                Created: {new Date(template.date_created).toLocaleDateString()}
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    )}
                  </div>
                )
              }
            ]}
            defaultValue="instructions"
          />
        </div>

        {/* Right Panel - Q&A Testing Interface */}
        <div className="flex flex-col bg-card rounded-lg border h-full">
          {/* Header */}
          <div className="p-4 border-b flex justify-between items-center">
            <div>
              <h3 className="font-medium">Q&A Testing</h3>
              <p className="text-sm text-muted-foreground">
                {activeTemplate ? activeTemplate.name : 'No Template Selected'}
              </p>
            </div>
            
            <div className="flex gap-2">
              <Button 
                onClick={updateAllAnswers} 
                disabled={isUpdating || qaTests.length === 0}
                variant="outline"
                size="sm"
              >
                {isUpdating ? (
                  <>
                    <div className="animate-spin h-4 w-4 border border-current border-t-transparent rounded-full mr-2" />
                    Updating...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 mr-2" />
                    Update All
                  </>
                )}
              </Button>
              
                <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm">
                      <Plus className="h-4 w-4 mr-2" />
                      Add Question
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{editingId ? 'Edit Test Question' : 'Add New Test Question'}</DialogTitle>
                      <DialogDescription>
                        {editingId ? 'Update the question and its expected answer.' : 'Create a new question with its expected answer to test the AI agent.'}
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div>
                        <Label htmlFor="question">Question</Label>
                        <Textarea
                          id="question"
                          value={newQuestion}
                          onChange={(e) => setNewQuestion(e.target.value)}
                          placeholder="Enter your test question..."
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <Label htmlFor="expected">Expected Answer</Label>
                        <Textarea
                          id="expected"
                          value={newExpectedAnswer}
                          onChange={(e) => setNewExpectedAnswer(e.target.value)}
                          placeholder="Enter the expected answer..."
                          className="mt-1"
                        />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={handleDialogClose}>
                        Cancel
                      </Button>
                      <Button onClick={addNewQuestion} disabled={!newQuestion.trim() || !newExpectedAnswer.trim()}>
                        {editingId ? 'Update Question' : 'Add Question'}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
            </div>
          </div>

          {/* Q&A List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {qaTests.map((qa) => (
              <Card key={qa.id} className="relative">
                <CardHeader className="pb-3">
                  <div className="flex justify-between items-start">
                    <CardTitle className="text-sm font-medium">{qa.question}</CardTitle>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => editQuestion(qa)}
                      >
                        <Edit className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => deleteQuestion(qa.id)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-3">
                    <div>
                      <Label className="text-xs text-muted-foreground">Actual Answer</Label>
                      <div className="mt-1 p-2 bg-muted/30 rounded text-xs">
                        {updatingId === qa.id ? (
                          <div className="flex items-center gap-2">
                            <div className="animate-spin h-3 w-3 border border-current border-t-transparent rounded-full" />
                            Updating...
                          </div>
                        ) : (
                          qa.actualAnswer || "Not tested yet"
                        )}
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Expected Answer</Label>
                      <div className="mt-1 p-2 bg-muted/30 rounded text-xs">
                        {qa.expectedAnswer}
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-between items-center text-xs text-muted-foreground">
                    {qa.lastUpdated && (
                      <span>Last updated: {qa.lastUpdated.toLocaleString()}</span>
                    )}
                    {qa.systemPromptVersion && (
                      <span className="px-2 py-1 bg-shakespeare-100 text-shakespeare-700 rounded-full text-xs">
                        {qa.systemPromptVersion}
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>

      {/* New Template Modal */}
      <Dialog open={isNewTemplateModalOpen} onOpenChange={setIsNewTemplateModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create New Template</DialogTitle>
            <DialogDescription>
              Create a new prompt template for the chat agent. You can optionally activate it immediately.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="template-name" className="text-sm font-medium">
                Template Name *
              </Label>
              <Input
                id="template-name"
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
                placeholder="e.g., Customer Service Agent v2"
                className="mt-1"
              />
            </div>
            
            <div>
              <Label htmlFor="template-description" className="text-sm font-medium">
                Description
              </Label>
              <Input
                id="template-description"
                value={newTemplateDescription}
                onChange={(e) => setNewTemplateDescription(e.target.value)}
                placeholder="Brief description of this template's purpose"
                className="mt-1"
              />
            </div>
            
            <div>
              <Label htmlFor="template-instructions" className="text-sm font-medium">
                Instructions *
              </Label>
              <Textarea
                id="template-instructions"
                value={newTemplateInstructions}
                onChange={(e) => setNewTemplateInstructions(e.target.value)}
                className="mt-1 min-h-[300px] font-mono text-sm"
                placeholder="Enter the system prompt instructions..."
              />
            </div>
            
            <div className="flex items-center space-x-2">
              <Checkbox
                id="activate-immediately"
                checked={activateImmediately}
                onCheckedChange={(checked) => setActivateImmediately(checked as boolean)}
              />
              <Label htmlFor="activate-immediately" className="text-sm">
                Activate this template immediately after creation
              </Label>
            </div>
          </div>
          
          <DialogFooter className="flex gap-2">
            <Button variant="outline" onClick={handleCloseNewTemplateModal}>
              Cancel
            </Button>
            <Button 
              onClick={handleCreateNewTemplate}
              disabled={!newTemplateName.trim() || !newTemplateInstructions.trim()}
            >
              {activateImmediately ? 'Create & Activate' : 'Create Template'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Template Modal */}
      <Dialog open={isEditTemplateModalOpen} onOpenChange={setIsEditTemplateModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Template</DialogTitle>
            <DialogDescription>
              Edit the selected prompt template. Changes will be saved immediately.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="edit-template-name" className="text-sm font-medium">
                Template Name *
              </Label>
              <Input
                id="edit-template-name"
                value={editTemplateName}
                onChange={(e) => setEditTemplateName(e.target.value)}
                placeholder="e.g., Customer Service Agent v2"
                className="mt-1"
              />
            </div>
            
            <div>
              <Label htmlFor="edit-template-description" className="text-sm font-medium">
                Description
              </Label>
              <Input
                id="edit-template-description"
                value={editTemplateDescription}
                onChange={(e) => setEditTemplateDescription(e.target.value)}
                placeholder="Brief description of this template's purpose"
                className="mt-1"
              />
            </div>
            
            <div>
              <Label htmlFor="edit-template-instructions" className="text-sm font-medium">
                Instructions *
              </Label>
              <Textarea
                id="edit-template-instructions"
                value={editTemplateInstructions}
                onChange={(e) => setEditTemplateInstructions(e.target.value)}
                className="mt-1 min-h-[300px] font-mono text-sm"
                placeholder="Enter the system prompt instructions..."
              />
            </div>
          </div>
          
          <DialogFooter className="flex gap-2">
            <Button variant="outline" onClick={handleCloseEditTemplateModal}>
              Cancel
            </Button>
            <Button 
              onClick={handleUpdateTemplate}
              disabled={!editTemplateName.trim() || !editTemplateInstructions.trim()}
            >
              Update Template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}