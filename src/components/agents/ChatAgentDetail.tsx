import { useState, useEffect } from "react";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { Plus, Play, Edit, Trash2, Save, Search, X } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { toast } from "../../hooks/use-toast";
import { api } from "../../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Label } from "../ui/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Checkbox } from "../ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { QATest, PromptTemplate, QAQuestion, ExecuteQATestsRequest, SystemAgent } from "../../types/index";
import { formatLocalDate, formatLocalDateTime, parseUTCDate } from "../../utils/dateUtils";

interface ChatAgentDetailProps {
  agent: SystemAgent;
}

export function ChatAgentDetail({ agent }: ChatAgentDetailProps) {
  const { user } = useAuth();

  // Q&A Testing State
  const [qaQuestions, setQaQuestions] = useState<QAQuestion[]>([]);
  const [qaTests, setQaTests] = useState<QATest[]>([]);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [newQuestion, setNewQuestion] = useState('');
  const [newExpectedAnswer, setNewExpectedAnswer] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Template State
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [activeTemplate, setActiveTemplate] = useState<PromptTemplate | null>(null);
  const [editableSystemPrompt, setEditableSystemPrompt] = useState('');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // New Template Modal
  const [isNewTemplateModalOpen, setIsNewTemplateModalOpen] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateDescription, setNewTemplateDescription] = useState('');
  const [newTemplateInstructions, setNewTemplateInstructions] = useState('');
  const [activateImmediately, setActivateImmediately] = useState(true);

  // Edit Template Modal
  const [isEditTemplateModalOpen, setIsEditTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<PromptTemplate | null>(null);
  const [editTemplateName, setEditTemplateName] = useState('');
  const [editTemplateDescription, setEditTemplateDescription] = useState('');
  const [editTemplateInstructions, setEditTemplateInstructions] = useState('');

  const defaultSystemPrompt = `You are a helpful AI assistant designed to provide general assistance and conversation.

Key capabilities:
- Answer questions on a wide variety of topics
- Provide explanations and clarifications
- Help with problem-solving and decision-making

Guidelines:
- Be concise but thorough in your responses
- Ask clarifying questions when needed
- Admit when you don't know something`;

  const highlightText = (text: string, query: string) => {
    if (!query.trim()) return text;
    const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);
    return parts.map((part, index) =>
      regex.test(part) ? <span key={index} className="bg-yellow-200 px-1 rounded">{part}</span> : part
    );
  };

  useEffect(() => { loadTemplates(); }, []);

  const loadTemplates = async () => {
    try {
      setIsLoading(true);
      const response = await api.getPromptTemplates();
      setTemplates(response.templates);
      const active = response.templates.find(t => t.is_active);
      if (active) {
        setActiveTemplate(active);
        setEditableSystemPrompt(active.instructions);
        await loadQAResultsForTemplate(active.id);
      } else if (response.templates.length > 0) {
        setActiveTemplate(response.templates[0]);
        setEditableSystemPrompt(response.templates[0].instructions);
        await loadQAResultsForTemplate(response.templates[0].id);
      } else {
        setEditableSystemPrompt(defaultSystemPrompt);
        await loadQAQuestions();
      }
      setHasUnsavedChanges(false);
    } catch (error) {
      console.error('Error loading templates:', error);
      toast({ title: "Error", description: "Failed to load prompt templates", variant: "destructive" });
      setEditableSystemPrompt(defaultSystemPrompt);
    } finally {
      setIsLoading(false);
    }
  };

  const loadQAQuestions = async () => {
    try {
      const response = await api.getQAQuestions();
      setQaQuestions(response.questions);
      const tests: QATest[] = response.questions.map(q => ({
        id: q.id, question: q.question, actualAnswer: '', expectedAnswer: q.expected_answer, status: 'pending' as const
      }));
      setQaTests(tests);
    } catch (error) {
      console.error('Error loading Q&A questions:', error);
      toast({ title: "Error", description: "Failed to load Q&A questions", variant: "destructive" });
    }
  };

  const loadQAResultsForTemplate = async (templateId: string) => {
    try {
      const questionsResponse = await api.getQAQuestions();
      setQaQuestions(questionsResponse.questions);
      const templateResponse = await api.getPromptTemplateWithResults(templateId);
      const tests: QATest[] = questionsResponse.questions.map(q => {
        const existingResult = templateResponse.test_results.find(r => r.question_id === q.id);
        if (existingResult) {
          const expectedLower = q.expected_answer.toLowerCase();
          const actualLower = existingResult.actual_response.toLowerCase();
          const status = actualLower.includes(expectedLower) ||
            expectedLower.split(' ').some(word => word.length > 3 && actualLower.includes(word))
            ? 'matching' : 'different';
          return {
            id: q.id, question: q.question, actualAnswer: existingResult.actual_response,
            expectedAnswer: q.expected_answer, status: status as 'matching' | 'different',
            lastUpdated: parseUTCDate(existingResult.timestamp), versionUsed: 1,
            systemPromptVersion: templateResponse.name
          };
        }
        return { id: q.id, question: q.question, actualAnswer: '', expectedAnswer: q.expected_answer, status: 'pending' as const };
      });
      setQaTests(tests);
    } catch (error) {
      console.error('Error loading Q&A results:', error);
      await loadQAQuestions();
    }
  };

  const getCurrentSystemPrompt = () => activeTemplate ? activeTemplate.instructions : defaultSystemPrompt;

  const handleSystemPromptChange = (value: string) => {
    setEditableSystemPrompt(value);
    setHasUnsavedChanges(value !== getCurrentSystemPrompt());
  };

  const handleSaveSystemPrompt = async () => {
    if (!hasUnsavedChanges || !activeTemplate) return;
    try {
      const updatedTemplate = await api.updatePromptTemplate(activeTemplate.id, {
        name: activeTemplate.name, description: activeTemplate.description, instructions: editableSystemPrompt
      });
      await loadTemplates();
      setActiveTemplate(updatedTemplate);
      setHasUnsavedChanges(false);
      toast({ title: "Success", description: `Template "${activeTemplate.name}" updated successfully` });
    } catch (error) {
      console.error('Error updating template:', error);
      toast({ title: "Error", description: "Failed to update template", variant: "destructive" });
    }
  };

  const handleCancelChanges = () => {
    setEditableSystemPrompt(getCurrentSystemPrompt());
    setHasUnsavedChanges(false);
  };

  const handleSelectTemplate = (templateId: string) => {
    const template = templates.find(t => t.id === templateId);
    if (!template) return;
    if (hasUnsavedChanges && !confirm("You have unsaved changes. Discard them?")) return;
    setActiveTemplate(template);
    setEditableSystemPrompt(template.instructions);
    setHasUnsavedChanges(false);
    loadQAResultsForTemplate(template.id);
  };

  const handleActivateTemplate = async (template: PromptTemplate) => {
    try {
      await api.activatePromptTemplate(template.id);
      await loadTemplates();
      setActiveTemplate(template);
      setEditableSystemPrompt(template.instructions);
      setHasUnsavedChanges(false);
      await loadQAResultsForTemplate(template.id);
      toast({ title: "Template Activated", description: `${template.name} is now active` });
    } catch (error) {
      console.error('Error activating template:', error);
      toast({ title: "Error", description: "Failed to activate template", variant: "destructive" });
    }
  };

  // New template handlers
  const handleOpenNewTemplateModal = () => {
    setNewTemplateName('');
    setNewTemplateDescription('');
    setNewTemplateInstructions(defaultSystemPrompt);
    setActivateImmediately(true);
    setIsNewTemplateModalOpen(true);
  };

  const handleCloseNewTemplateModal = () => {
    setIsNewTemplateModalOpen(false);
    setNewTemplateName(''); setNewTemplateDescription(''); setNewTemplateInstructions('');
    setActivateImmediately(true);
  };

  const handleCreateNewTemplate = async () => {
    if (!newTemplateName.trim() || !newTemplateInstructions.trim() || !user?.id) {
      toast({ title: "Validation Error", description: "Please fill in all required fields", variant: "destructive" });
      return;
    }
    try {
      const newTemplate = await api.createPromptTemplate({
        name: newTemplateName.trim(),
        description: newTemplateDescription.trim() || `Template created on ${formatLocalDateTime(new Date().toISOString())}`,
        instructions: newTemplateInstructions.trim(), created_by: user.id
      });
      if (activateImmediately) {
        await api.activatePromptTemplate(newTemplate.id);
        setActiveTemplate(newTemplate);
        setEditableSystemPrompt(newTemplate.instructions);
        setHasUnsavedChanges(false);
      }
      await loadTemplates();
      handleCloseNewTemplateModal();
      toast({ title: "Success", description: `Template "${newTemplateName}" ${activateImmediately ? 'created and activated' : 'created'} successfully` });
    } catch (error) {
      console.error('Error creating template:', error);
      toast({ title: "Error", description: "Failed to create template", variant: "destructive" });
    }
  };

  // Edit template handlers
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
  };

  const handleUpdateTemplate = async () => {
    if (!editTemplateName.trim() || !editTemplateInstructions.trim() || !editingTemplate) {
      toast({ title: "Validation Error", description: "Please fill in all required fields", variant: "destructive" });
      return;
    }
    try {
      const updatedTemplate = await api.updatePromptTemplate(editingTemplate.id, {
        name: editTemplateName.trim(), description: editTemplateDescription.trim(), instructions: editTemplateInstructions.trim()
      });
      if (activeTemplate?.id === editingTemplate.id) {
        setActiveTemplate(updatedTemplate);
        setEditableSystemPrompt(updatedTemplate.instructions);
        setHasUnsavedChanges(false);
      }
      await loadTemplates();
      handleCloseEditTemplateModal();
      toast({ title: "Success", description: `Template "${editTemplateName}" updated successfully` });
    } catch (error) {
      console.error('Error updating template:', error);
      toast({ title: "Error", description: "Failed to update template", variant: "destructive" });
    }
  };

  const handleDeleteTemplate = async () => {
    if (!editingTemplate) return;
    if (!confirm(`Delete "${editingTemplate.name}"? This cannot be undone.`)) return;
    try {
      await api.deletePromptTemplate(editingTemplate.id);
      if (activeTemplate?.id === editingTemplate.id) {
        setActiveTemplate(null);
        setEditableSystemPrompt(defaultSystemPrompt);
        setHasUnsavedChanges(false);
      }
      await loadTemplates();
      handleCloseEditTemplateModal();
      toast({ title: "Template Deleted", description: `"${editingTemplate.name}" has been deleted` });
    } catch (error) {
      console.error('Error deleting template:', error);
      toast({ title: "Error", description: "Failed to delete template", variant: "destructive" });
    }
  };

  // Q&A handlers
  const updateAllAnswers = async () => {
    if (!user?.id || qaQuestions.length === 0) return;
    setIsUpdating(true);
    try {
      const executeData: ExecuteQATestsRequest = {
        source_id: "68c1939a77ac17aa078792a3",
        question_ids: qaQuestions.map(q => q.id)
      };
      const response = await api.executeQATests(executeData);
      if (response?.test_results) {
        setQaTests(prev => prev.map(qa => {
          const result = response.test_results.find(r => r.question_id === qa.id);
          if (result) {
            const expectedLower = qa.expectedAnswer.toLowerCase();
            const actualLower = result.actual_response.toLowerCase();
            const status = actualLower.includes(expectedLower) ||
              expectedLower.split(' ').some(word => word.length > 3 && actualLower.includes(word))
              ? 'matching' : 'different';
            return {
              ...qa, actualAnswer: result.actual_response, status: status as 'matching' | 'different',
              lastUpdated: parseUTCDate(result.timestamp), versionUsed: activeTemplate ? 1 : 0,
              systemPromptVersion: response.template_name || 'Default'
            };
          }
          return qa;
        }));
        toast({ title: "Success", description: `${response.executed_questions} of ${response.total_questions} tests executed.` });
      }
    } catch (error) {
      console.error('Error executing Q&A tests:', error);
      toast({ title: "Error", description: "Failed to execute Q&A tests", variant: "destructive" });
    } finally {
      setIsUpdating(false);
    }
  };

  const addNewQuestion = async () => {
    if (!newQuestion.trim() || !newExpectedAnswer.trim() || !user?.id) return;
    try {
      if (editingId) {
        await api.updateQAQuestion(editingId, { question: newQuestion.trim(), expected_answer: newExpectedAnswer.trim() });
        toast({ title: "Success", description: "Question updated successfully" });
      } else {
        await api.createQAQuestion({ question: newQuestion.trim(), expected_answer: newExpectedAnswer.trim(), category: '', difficulty: '', created_by: user.id });
        toast({ title: "Success", description: "New question added successfully" });
      }
      await loadQAQuestions();
      setNewQuestion(''); setNewExpectedAnswer(''); setEditingId(null); setIsDialogOpen(false);
    } catch (error) {
      console.error('Error saving question:', error);
      toast({ title: "Error", description: "Failed to save question", variant: "destructive" });
    }
  };

  const editQuestion = (qa: QATest) => {
    setNewQuestion(qa.question);
    setNewExpectedAnswer(qa.expectedAnswer);
    setEditingId(qa.id);
    setIsDialogOpen(true);
  };

  const handleDialogClose = () => {
    setIsDialogOpen(false);
    setNewQuestion(''); setNewExpectedAnswer(''); setEditingId(null);
  };

  const deleteQuestion = async (id: string) => {
    try {
      await api.deleteQAQuestion(id);
      await loadQAQuestions();
      toast({ title: "Success", description: "Question deleted successfully" });
    } catch (error) {
      console.error('Error deleting question:', error);
      toast({ title: "Error", description: "Failed to delete question", variant: "destructive" });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <div className="animate-spin h-8 w-8 border-2 border-current border-t-transparent rounded-full" />
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      <Tabs defaultValue="instructions" className="flex-1 flex flex-col">
        <TabsList>
          <TabsTrigger value="instructions">Instructions</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="qa">Q&A Testing</TabsTrigger>
        </TabsList>

        {/* Instructions Tab */}
        <TabsContent value="instructions" className="flex-1 flex flex-col space-y-4 mt-4">
          <div className="flex items-center gap-2 flex-wrap">
            <Select value={activeTemplate?.id || ''} onValueChange={handleSelectTemplate}>
              <SelectTrigger className="w-64">
                <SelectValue placeholder="Select template..." />
              </SelectTrigger>
              <SelectContent>
                {templates.map(t => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}{t.is_active ? ' (Active)' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {activeTemplate?.is_active && <Badge variant="secondary" className="text-xs">Active</Badge>}
          </div>

          <Textarea
            value={editableSystemPrompt}
            onChange={e => handleSystemPromptChange(e.target.value)}
            className="flex-1 min-h-[400px] font-mono text-sm"
            placeholder="Enter your system prompt..."
          />

          <div className="flex items-center justify-end gap-2">
            {hasUnsavedChanges && (
              <Button onClick={handleCancelChanges} size="sm" variant="outline" className="bg-red-500 text-white border-red-500 hover:bg-red-600 hover:text-red-100">
                Cancel
              </Button>
            )}
            <Button onClick={handleSaveSystemPrompt} disabled={!hasUnsavedChanges} size="sm" variant={hasUnsavedChanges ? "default" : "outline"}>
              <Save className="h-4 w-4 mr-2" />Save
            </Button>
          </div>
        </TabsContent>

        {/* Templates Tab */}
        <TabsContent value="templates" className="flex-1 space-y-4 mt-4">
          <div className="flex justify-between items-center">
            <Badge variant="outline" className="text-xs">{templates.length} template{templates.length !== 1 ? 's' : ''}</Badge>
            <Button onClick={handleOpenNewTemplateModal} size="sm">
              <Plus className="h-4 w-4 mr-2" />New Template
            </Button>
          </div>
          <div className="space-y-3">
            {templates
              .sort((a, b) => (a.is_active && !b.is_active ? -1 : !a.is_active && b.is_active ? 1 : 0))
              .map(template => (
                <Card key={template.id} className={`cursor-pointer transition-colors ${activeTemplate?.id === template.id ? 'bg-shakespeare-100 border-none' : ''}`}
                  onClick={() => handleOpenEditTemplateModal(template)}>
                  <CardHeader className="pb-2">
                    <div className="flex justify-between items-start">
                      <div>
                        <CardTitle className={`text-sm font-medium ${activeTemplate?.id === template.id ? 'text-shakespeare-900' : ''}`}>{template.name}</CardTitle>
                        <p className={`text-xs mt-1 ${activeTemplate?.id === template.id ? 'text-shakespeare-900' : 'text-muted-foreground'}`}>{template.description}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {template.is_active && <Badge variant="secondary" className="text-xs">Active</Badge>}
                        <Button size="sm" variant="ghost" onClick={e => { e.stopPropagation(); handleOpenEditTemplateModal(template); }} className="h-6 w-6 p-0">
                          <Edit className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="flex justify-between items-end">
                      <div className={`text-xs ${activeTemplate?.id === template.id ? 'text-shakespeare-900' : 'text-muted-foreground'}`}>
                        Created: {formatLocalDate(template.date_created)}
                      </div>
                      {!template.is_active && (
                        <Button size="sm" onClick={e => { e.stopPropagation(); handleActivateTemplate(template); }} className="h-7">Activate</Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
          </div>
        </TabsContent>

        {/* Q&A Testing Tab */}
        <TabsContent value="qa" className="flex-1 flex flex-col space-y-4 mt-4">
          <div className="flex items-center justify-between gap-2">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search questions..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-9 pr-9" />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="flex gap-2">
              {qaTests.some(t => t.actualAnswer && t.lastUpdated) && <Badge variant="outline" className="text-xs">Cached Results</Badge>}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button onClick={updateAllAnswers} disabled={isUpdating || qaQuestions.length === 0} variant="outline" size="icon">
                    {isUpdating ? <div className="animate-spin h-4 w-4 border border-current border-t-transparent rounded-full" /> : <Play className="h-4 w-4" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent><p>{qaTests.some(t => t.actualAnswer && t.lastUpdated) ? 'Re-Execute All Tests' : 'Execute All Tests'}</p></TooltipContent>
              </Tooltip>
              <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogTrigger asChild>
                  <Tooltip>
                    <TooltipTrigger asChild><Button size="icon"><Plus className="h-4 w-4" /></Button></TooltipTrigger>
                    <TooltipContent><p>Add Question</p></TooltipContent>
                  </Tooltip>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{editingId ? 'Edit Test Question' : 'Add New Test Question'}</DialogTitle>
                    <DialogDescription>{editingId ? 'Update the question and its expected answer.' : 'Create a new question with its expected answer.'}</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="question">Question</Label>
                      <Textarea id="question" value={newQuestion} onChange={e => setNewQuestion(e.target.value)} placeholder="Enter your test question..." className="mt-1" />
                    </div>
                    <div>
                      <Label htmlFor="expected">Expected Answer</Label>
                      <Textarea id="expected" value={newExpectedAnswer} onChange={e => setNewExpectedAnswer(e.target.value)} placeholder="Enter the expected answer..." className="mt-1" />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={handleDialogClose}>Cancel</Button>
                    <Button onClick={addNewQuestion} disabled={!newQuestion.trim() || !newExpectedAnswer.trim()}>{editingId ? 'Update' : 'Add'} Question</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-4">
            {qaTests.filter(qa => qa.question.toLowerCase().includes(searchQuery.toLowerCase()) || qa.expectedAnswer.toLowerCase().includes(searchQuery.toLowerCase()))
              .map(qa => (
                <Card key={qa.id} className="border">
                  <CardHeader className="pb-3">
                    <div className="flex justify-between items-start">
                      <CardTitle className="text-base font-bold flex-1">Q. {highlightText(qa.question, searchQuery)}</CardTitle>
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="ghost" onClick={() => editQuestion(qa)}><Edit className="h-3 w-3" /></Button>
                        <Button size="sm" variant="ghost" onClick={() => deleteQuestion(qa.id)}><Trash2 className="h-3 w-3" /></Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div>
                      <Label className="text-xs text-muted-foreground">Actual Answer</Label>
                      <div className="mt-1 p-2 bg-muted/30 rounded text-xs">
                        {isUpdating ? (
                          <div className="flex items-center gap-2">
                            <div className="animate-spin h-3 w-3 border border-current border-t-transparent rounded-full" />Updating...
                          </div>
                        ) : qa.actualAnswer || "Not tested yet"}
                      </div>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground">Expected Answer</Label>
                      <div className="mt-1 p-2 bg-muted/30 rounded text-xs">{highlightText(qa.expectedAnswer, searchQuery)}</div>
                    </div>
                    <div className="flex justify-between items-center text-xs text-muted-foreground">
                      {qa.lastUpdated && <span>Last updated: {formatLocalDateTime(qa.lastUpdated)}</span>}
                      {qa.systemPromptVersion && (
                        <span className="px-2 py-1 bg-shakespeare-100 text-shakespeare-700 rounded-full text-xs">{qa.systemPromptVersion}</span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* New Template Modal */}
      <Dialog open={isNewTemplateModalOpen} onOpenChange={setIsNewTemplateModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create New Template</DialogTitle>
            <DialogDescription>Create a new prompt template for the chat agent.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div><Label>Template Name *</Label><Input value={newTemplateName} onChange={e => setNewTemplateName(e.target.value)} placeholder="e.g., Customer Service Agent v2" className="mt-1" /></div>
            <div><Label>Description</Label><Input value={newTemplateDescription} onChange={e => setNewTemplateDescription(e.target.value)} placeholder="Brief description" className="mt-1" /></div>
            <div><Label>Instructions *</Label><Textarea value={newTemplateInstructions} onChange={e => setNewTemplateInstructions(e.target.value)} className="mt-1 min-h-[300px] font-mono text-sm" placeholder="Enter instructions..." /></div>
            <div className="flex items-center space-x-2">
              <Checkbox id="activate-new" checked={activateImmediately} onCheckedChange={checked => setActivateImmediately(checked as boolean)} />
              <Label htmlFor="activate-new" className="text-sm">Activate immediately after creation</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleCloseNewTemplateModal}>Cancel</Button>
            <Button onClick={handleCreateNewTemplate} disabled={!newTemplateName.trim() || !newTemplateInstructions.trim()}>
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
            <DialogDescription>Edit the selected prompt template.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div><Label>Template Name *</Label><Input value={editTemplateName} onChange={e => setEditTemplateName(e.target.value)} className="mt-1" /></div>
            <div><Label>Description</Label><Input value={editTemplateDescription} onChange={e => setEditTemplateDescription(e.target.value)} className="mt-1" /></div>
            <div><Label>Instructions *</Label><Textarea value={editTemplateInstructions} onChange={e => setEditTemplateInstructions(e.target.value)} className="mt-1 min-h-[300px] font-mono text-sm" /></div>
          </div>
          <DialogFooter className="flex justify-start items-center gap-2">
            <Button variant="destructive" onClick={handleDeleteTemplate}><Trash2 className="h-4 w-4 mr-1" />Delete</Button>
            <Button variant="outline" onClick={handleCloseEditTemplateModal}>Cancel</Button>
            <Button onClick={handleUpdateTemplate} disabled={!editTemplateName.trim() || !editTemplateInstructions.trim()}>Update Template</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
